from asyncio import gather
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from os import getenv
from pathlib import Path
from secrets import token_urlsafe
from uuid import uuid4

import httpx
import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import delete, select, update

from flowlab.auth import COOKIE_NAME
from flowlab.database import session_factory
from flowlab.main import app
from flowlab.persistence_models import Account, AccountSession

ORIGIN = {"Origin": "http://testserver"}


@pytest.fixture
def anyio_backend():
    return "asyncio"


def client_for(**kwargs):
    return httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://testserver", **kwargs
    )


@pytest.fixture(scope="module")
def storage_url():
    url = getenv("FLOWLAB_TEST_DATABASE_URL")
    if not url:
        pytest.skip("Establece FLOWLAB_TEST_DATABASE_URL para probar PostgreSQL.")
    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    with session_factory(url).kw["bind"].begin() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "head")
        command.check(config)
    return url


@pytest.fixture
def storage(storage_url, monkeypatch):
    monkeypatch.setenv("FLOWLAB_DATABASE_URL", storage_url)
    monkeypatch.delenv("FLOWLAB_PUBLIC_ORIGIN", raising=False)
    monkeypatch.setenv("FLOWLAB_COOKIE_SECURE", "false")
    return session_factory(storage_url)


@pytest.fixture
def account(storage):
    identity = {"email": f"flowlab-{uuid4().hex}@example.com", "password": token_urlsafe(24)}
    try:
        yield identity
    finally:
        with storage.begin() as db:
            db.execute(delete(Account).where(Account.email == identity["email"]))


@pytest.mark.anyio
async def test_session_storage_revocation_and_expiration(storage, account):
    async with client_for() as client:
        response = await client.post("/api/auth/register", json=account, headers=ORIGIN)
        assert response.status_code == 201
        assert response.headers["cache-control"] == "no-store"
        assert "httponly" in response.headers["set-cookie"].lower()
        assert "samesite=strict" in response.headers["set-cookie"].lower()
        assert "path=/api" in response.headers["set-cookie"].lower()
        first_token = client.cookies[COOKIE_NAME]
        digest = sha256(first_token.encode()).hexdigest()

        with storage.begin() as db:
            values = db.execute(
                select(AccountSession.token_digest, Account.password_hash)
                .join(Account, AccountSession.account_id == Account.id)
                .where(Account.email == account["email"])
            ).one()
            assert values.token_digest == digest
            assert values.password_hash.startswith("$argon2id$")
            assert account["password"] not in values.password_hash

        assert (await client.get("/api/auth/session")).json()["user"]["email"] == account["email"]
        logout = await client.post("/api/auth/logout", headers=ORIGIN)
        assert logout.status_code == 204
        assert "max-age=0" in logout.headers["set-cookie"].lower()
        with storage.begin() as db:
            assert db.get(AccountSession, digest) is None

        assert (
            await client.post("/api/auth/login", headers=ORIGIN, json=account)
        ).status_code == 200
        renewed = client.cookies[COOKIE_NAME]
        assert renewed != first_token
        with storage.begin() as db:
            db.execute(
                update(AccountSession)
                .where(AccountSession.token_digest == sha256(renewed.encode()).hexdigest())
                .values(expires_at=datetime.now(UTC) - timedelta(seconds=1))
            )
        assert (await client.get("/api/auth/session")).json() == {"user": None}
        assert (await client.get("/api/projects")).status_code == 401


@pytest.mark.anyio
async def test_session_and_simulation_remain_separate_without_storage(monkeypatch, linear_config):
    monkeypatch.delenv("FLOWLAB_DATABASE_URL", raising=False)
    async with client_for() as client:
        assert (await client.get("/api/auth/session")).status_code == 503
        assert (await client.post("/api/simulations", json=linear_config)).status_code == 200


@pytest.mark.anyio
async def test_concurrent_scenario_updates_preserve_single_new_revision(account, linear_config):
    async with client_for() as client:
        assert (
            await client.post("/api/auth/register", json=account, headers=ORIGIN)
        ).status_code == 201
        project = await client.post(
            "/api/projects", headers=ORIGIN, json={"name": "Banco de pruebas"}
        )
        assert project.status_code == 201
        scenarios = f"/api/projects/{project.json()['id']}/scenarios"
        created = await client.post(
            scenarios, headers=ORIGIN, json={"name": "Base", "config": linear_config}
        )
        assert created.status_code == 201
        scenario = created.json()
        path = f"{scenarios}/{scenario['id']}"
        headers = {**ORIGIN, "X-FlowLab-Scenario-Version": scenario["scenario_version_id"]}
        token = client.cookies[COOKIE_NAME]

        async def save(capacity):
            config = {
                **linear_config,
                "stations": [{**linear_config["stations"][0], "capacity": capacity}],
            }
            async with client_for(cookies={COOKIE_NAME: token}) as second:
                return await second.patch(path, headers=headers, json={"config": config})

        updates = await gather(save(2), save(3))
        assert sorted(response.status_code for response in updates) == [200, 409]
        committed = next(response.json() for response in updates if response.status_code == 200)
        assert (await client.get(path)).json() == committed
