"""SQLAlchemy 2.x database engine, session factory, and helpers.

Supports both PostgreSQL (production/local) and SQLite (fast unit tests).
Resolves DATABASE_URL from the environment / app.core.config.get_settings()
so .env configuration is respected while keeping backwards compatibility.
"""

from __future__ import annotations

import os
from collections.abc import Generator
from typing import Any

from sqlalchemy import JSON, Engine, create_engine, event
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

DEFAULT_DATABASE_URL = (
    "postgresql+psycopg://postgres:postgres@localhost:5432/twiggy_genie"
)

# Portable JSON column type: JSONB on PostgreSQL, JSON on SQLite/others.
JSONType = JSON().with_variant(JSONB(), "postgresql")


class Base(DeclarativeBase):
    """Declarative base class for all ORM models."""


def get_database_url() -> str:
    env_url = os.getenv("DATABASE_URL")
    if env_url:
        return env_url
    try:
        from .config import get_settings

        settings_url = get_settings().DATABASE_URL
        if settings_url:
            return settings_url
    except Exception:
        pass
    return os.getenv("DATABASE_URL", DEFAULT_DATABASE_URL)


def _create_engine(url: str) -> Engine:
    is_sqlite = url.startswith("sqlite")
    kwargs: dict[str, Any] = {"pool_pre_ping": True}
    if is_sqlite:
        kwargs["connect_args"] = {"check_same_thread": False}
    else:
        kwargs.update(
            {
                "pool_size": int(os.getenv("DB_POOL_SIZE", "10")),
                "max_overflow": int(os.getenv("DB_MAX_OVERFLOW", "20")),
                "pool_recycle": int(os.getenv("DB_POOL_RECYCLE", "1800")),
            }
        )
    eng = create_engine(url, **kwargs)
    if is_sqlite:
        @event.listens_for(eng, "connect")
        def _set_sqlite_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.execute("PRAGMA busy_timeout=5000")
            cursor.close()
    return eng


DATABASE_URL = get_database_url()
engine = _create_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db(target_engine: Engine | None = None) -> None:
    """Create all tables registered on Base.metadata."""
    # Ensure all models are imported before creating metadata.
    from .. import models  # noqa: F401

    Base.metadata.create_all(bind=target_engine or engine)
