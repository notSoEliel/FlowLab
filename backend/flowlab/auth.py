from collections import OrderedDict, deque
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from os import getenv
from re import fullmatch
from secrets import token_urlsafe
from threading import BoundedSemaphore, Lock
from time import monotonic
from typing import Annotated
from urllib.parse import urlsplit
from uuid import UUID

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import delete, func, select, update
from sqlalchemy.dialects.postgresql import insert

from flowlab.contracts import InputModel
from flowlab.database import Database
from flowlab.persistence_models import Account, AccountSession

COOKIE_NAME = "flowlab_session"
SESSION_AGE = timedelta(days=7)
PASSWORD_HASHER = PasswordHasher()
DUMMY_HASH = PASSWORD_HASHER.hash(token_urlsafe(32))
HASH_SLOTS = BoundedSemaphore(4)


class Credentials(InputModel):
    email: EmailStr
    password: Annotated[str, Field(min_length=1, max_length=128)]

    @field_validator("email")
    @classmethod
    def normalize_address(cls, value: str) -> str:
        normalized = value.lower()
        if len(normalized) > 254:
            raise ValueError("El correo supera 254 caracteres.")
        return normalized

    @field_validator("password")
    @classmethod
    def valid_unicode(cls, value: str) -> str:
        value.encode("utf-8")
        return value


class Registration(Credentials):
    password: Annotated[str, Field(min_length=12, max_length=128)]


class User(BaseModel):
    id: UUID
    email: str


class SessionInfo(BaseModel):
    user: User | None


class AuthAttemptLimiter:
    window = 60
    peer_limit = 24
    service_limit = 120
    max_peers = 2_048

    def __init__(self) -> None:
        self._lock = Lock()
        self._peers: OrderedDict[str, deque[float]] = OrderedDict()
        self._all: deque[float] = deque()

    def allow(self, peer: str) -> bool:
        now = monotonic()
        threshold = now - self.window
        with self._lock:
            while self._all and self._all[0] <= threshold:
                self._all.popleft()
            if len(self._all) >= self.service_limit:
                return False
            attempts = self._peers.setdefault(peer, deque())
            self._peers.move_to_end(peer)
            if len(self._peers) > self.max_peers:
                self._peers.popitem(last=False)
            while attempts and attempts[0] <= threshold:
                attempts.popleft()
            if len(attempts) >= self.peer_limit:
                return False
            attempts.append(now)
            self._all.append(now)
            return True


attempts = AuthAttemptLimiter()


def restrict_attempts(request: Request) -> None:
    peer = request.client.host if request.client is not None else "unknown"
    if not attempts.allow(peer):
        raise HTTPException(
            status_code=429,
            detail="Hay demasiados intentos. Espera un minuto e inténtalo de nuevo.",
            headers={"Retry-After": str(attempts.window)},
        )


def origin_tuple(value: str) -> tuple[str, str, int] | None:
    try:
        parsed = urlsplit(value)
        if (
            parsed.scheme not in {"http", "https"}
            or parsed.path not in {"", "/"}
            or parsed.query
            or parsed.fragment
            or parsed.username is not None
            or parsed.hostname is None
        ):
            return None
        default_port = 443 if parsed.scheme == "https" else 80
        return parsed.scheme, parsed.hostname.lower(), parsed.port or default_port
    except ValueError:
        return None


def browser_request(request: Request, response: Response) -> None:
    response.headers["Cache-Control"] = "no-store"
    if request.method in {"GET", "HEAD", "OPTIONS"}:
        return
    origins = request.headers.getlist("origin")
    if not origins:
        # CLI clients may omit Origin. Browsers still identify cross-site requests.
        if request.headers.get("sec-fetch-site") in {None, "none", "same-origin"}:
            return
    elif len(origins) == 1:
        public_origin = getenv("FLOWLAB_PUBLIC_ORIGIN")
        if public_origin:
            expected = origin_tuple(public_origin)
        else:
            hosts = request.headers.getlist("host")
            expected = (
                origin_tuple(f"{request.scope['scheme']}://{hosts[0]}") if len(hosts) == 1 else None
            )
        if expected is not None and origin_tuple(origins[0]) == expected:
            return
    raise HTTPException(
        status_code=403, detail="El origen de la solicitud no coincide con FlowLab."
    )


router = APIRouter(prefix="/api/auth", tags=["auth"], dependencies=[Depends(browser_request)])


def cookie_secure() -> bool:
    return getenv("FLOWLAB_COOKIE_SECURE", "false").lower() in {"1", "true", "yes"}


def cookie_digest(request: Request) -> str | None:
    token = request.cookies.get(COOKIE_NAME, "")
    if not fullmatch(r"[A-Za-z0-9_-]{43}", token):
        return None
    return sha256(token.encode("ascii")).hexdigest()


def optional_user(request: Request, db: Database) -> User | None:
    digest = cookie_digest(request)
    if digest is None:
        return None
    row = db.execute(
        select(Account.id, Account.email)
        .join(AccountSession)
        .where(AccountSession.token_digest == digest, AccountSession.expires_at > func.now())
    ).one_or_none()
    return User(id=row.id, email=row.email) if row is not None else None


def authenticated_user(user: Annotated[User | None, Depends(optional_user)]) -> User:
    if user is None:
        raise HTTPException(status_code=401, detail="Inicia sesión para consultar tus proyectos.")
    return user


CurrentUser = Annotated[User, Depends(authenticated_user)]


def end_session(request: Request, db: Database) -> None:
    if digest := cookie_digest(request):
        db.execute(delete(AccountSession).where(AccountSession.token_digest == digest))


def start_session(request: Request, response: Response, db: Database, user: User) -> SessionInfo:
    end_session(request, db)
    db.execute(delete(AccountSession).where(AccountSession.expires_at <= func.now()))
    token = token_urlsafe(32)
    db.add(
        AccountSession(
            token_digest=sha256(token.encode("ascii")).hexdigest(),
            account_id=user.id,
            expires_at=datetime.now(UTC) + SESSION_AGE,
        )
    )
    db.commit()
    response.set_cookie(
        COOKIE_NAME,
        token,
        path="/api",
        max_age=int(SESSION_AGE.total_seconds()),
        httponly=True,
        secure=cookie_secure(),
        samesite="strict",
    )
    return SessionInfo(user=user)


def reserve_hash_slot() -> None:
    if not HASH_SLOTS.acquire(blocking=False):
        raise HTTPException(
            status_code=429,
            detail="Hay demasiadas verificaciones en curso. Inténtalo de nuevo.",
            headers={"Retry-After": "1"},
        )


@router.get("/session")
def session_info(user: Annotated[User | None, Depends(optional_user)]) -> SessionInfo:
    return SessionInfo(user=user)


@router.post("/register", status_code=201, dependencies=[Depends(restrict_attempts)])
def register(
    payload: Registration, request: Request, response: Response, db: Database
) -> SessionInfo:
    reserve_hash_slot()
    try:
        password_hash = PASSWORD_HASHER.hash(payload.password)
    finally:
        HASH_SLOTS.release()
    row = db.execute(
        insert(Account)
        .values(email=payload.email, password_hash=password_hash)
        .on_conflict_do_nothing(index_elements=[Account.email])
        .returning(Account.id, Account.email)
    ).one_or_none()
    if row is None:
        raise HTTPException(status_code=409, detail="Ya existe una cuenta con ese correo.")
    return start_session(request, response, db, User(id=row.id, email=row.email))


@router.post("/login", dependencies=[Depends(restrict_attempts)])
def login(payload: Credentials, request: Request, response: Response, db: Database) -> SessionInfo:
    row = db.execute(
        select(Account.id, Account.email, Account.password_hash).where(
            Account.email == payload.email
        )
    ).one_or_none()
    db.rollback()
    password_hash = row.password_hash if row is not None else DUMMY_HASH

    reserve_hash_slot()
    try:
        try:
            verified = PASSWORD_HASHER.verify(password_hash, payload.password)
        except (VerificationError, InvalidHashError):
            verified = False
        if row is None or not verified:
            raise HTTPException(status_code=401, detail="El correo o la contraseña no son válidos.")
        replacement_hash = (
            PASSWORD_HASHER.hash(payload.password)
            if PASSWORD_HASHER.check_needs_rehash(password_hash)
            else None
        )
    finally:
        HASH_SLOTS.release()

    if replacement_hash:
        db.execute(
            update(Account)
            .where(Account.id == row.id, Account.password_hash == password_hash)
            .values(password_hash=replacement_hash)
        )
    return start_session(request, response, db, User(id=row.id, email=row.email))


@router.post("/logout", status_code=204, response_class=Response)
def logout(request: Request, response: Response, db: Database) -> Response:
    end_session(request, db)
    db.commit()
    response.delete_cookie(
        COOKIE_NAME, path="/api", httponly=True, secure=cookie_secure(), samesite="strict"
    )
    response.status_code = 204
    return response
