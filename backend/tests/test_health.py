"""Tests for the /api/health endpoint supporting GET and HEAD."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")

from app.core.database import Base, get_db  # noqa: E402
from app.main import create_app  # noqa: E402


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)

    app = create_app()

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()
    engine.dispose()


def test_health_get_returns_200_with_expected_payload(client: TestClient) -> None:
    res = client.get("/api/health")

    assert res.status_code == 200
    assert res.headers["content-type"].startswith("application/json")
    body = res.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"
    assert "app" in body
    assert isinstance(body["mcp_mounted"], bool)


def test_health_head_returns_200_with_empty_body(client: TestClient) -> None:
    get_res = client.get("/api/health")
    head_res = client.head("/api/health")

    assert head_res.status_code == 200
    assert head_res.content == b""
    assert head_res.headers["content-type"] == get_res.headers["content-type"]
    assert head_res.headers["content-length"] == get_res.headers["content-length"]
    assert "x-request-id" in head_res.headers


def test_health_route_supports_only_get_and_head_without_duplicates(
    client: TestClient,
) -> None:
    openapi_paths = client.get("/openapi.json").json()["paths"]
    assert "/api/health" in openapi_paths
    assert set(openapi_paths["/api/health"].keys()) == {"get", "head"}
    assert client.post("/api/health").status_code == 405
