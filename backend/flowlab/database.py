from collections.abc import Iterator
from functools import lru_cache
from os import getenv
from typing import Annotated

from fastapi import Depends, HTTPException
from sqlalchemy import create_engine, make_url
from sqlalchemy.engine import URL
from sqlalchemy.exc import ArgumentError
from sqlalchemy.orm import Session, sessionmaker

DATABASE_UNAVAILABLE = "El almacenamiento de proyectos no está disponible."


def postgres_url(value: str) -> URL:
    url = make_url(value)
    if url.drivername not in {"postgresql", "postgresql+psycopg", "postgres"}:
        raise ValueError("FLOWLAB_DATABASE_URL debe identificar una base PostgreSQL.")
    return url.set(drivername="postgresql+psycopg")


@lru_cache(maxsize=4)
def session_factory(database_url: str) -> sessionmaker[Session]:
    engine = create_engine(
        postgres_url(database_url),
        pool_pre_ping=True,
        pool_size=5,
        max_overflow=5,
        pool_timeout=5,
        connect_args={"connect_timeout": 5},
    )
    return sessionmaker(engine, expire_on_commit=False)


def database_session() -> Iterator[Session]:
    database_url = getenv("FLOWLAB_DATABASE_URL")
    if not database_url:
        raise HTTPException(status_code=503, detail=DATABASE_UNAVAILABLE)
    try:
        factory = session_factory(database_url)
    except (ArgumentError, ValueError):
        raise HTTPException(status_code=503, detail=DATABASE_UNAVAILABLE) from None
    with factory() as session:
        yield session


Database = Annotated[Session, Depends(database_session)]
