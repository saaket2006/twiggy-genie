"""Tests for authentication, JWT security, profile management, and /api/eval/token."""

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
from app.core.security import (  # noqa: E402
    AuthenticationError,
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)
from app.main import create_app  # noqa: E402
from app.models import Restaurant, User  # noqa: E402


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
    with TestClient(app) as tc:
        yield tc, TestingSession

    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def test_password_hashing_roundtrip():
    pw = "super-secret-123"
    hashed = hash_password(pw)
    assert hashed != pw
    assert verify_password(pw, hashed) is True
    assert verify_password("wrong-password", hashed) is False


def test_jwt_create_decode_and_reject_expired():
    token = create_access_token("user-123", expires_minutes=10)
    payload = decode_access_token(token)
    assert payload["sub"] == "user-123"
    assert "exp" in payload

    expired = create_access_token("user-123", expires_minutes=-5)
    with pytest.raises(AuthenticationError):
        decode_access_token(expired)

    with pytest.raises(AuthenticationError):
        decode_access_token("not.a.valid.jwt")


def test_signup_login_me_and_profile_update(client):
    tc, _ = client

    resp = tc.post(
        "/api/auth/signup",
        json={
            "name": "Asha Rao",
            "email": "asha@example.com",
            "password": "password123",
            "city": "Bengaluru",
            "delivery_address": "Indiranagar 100ft Rd",
            "diet": "veg",
            "allergens": ["Peanut", "dairy"],
            "default_budget": 600,
        },
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert "token" in data
    assert data["user"]["email"] == "asha@example.com"
    assert data["user"]["allergens"] == ["peanut", "dairy"]
    token = data["token"]

    # Duplicate email rejected
    dup = tc.post(
        "/api/auth/signup",
        json={
            "name": "Asha 2",
            "email": "asha@example.com",
            "password": "password123",
        },
    )
    assert dup.status_code == 409

    # Login succeeds with right password, fails with wrong password
    bad_login = tc.post(
        "/api/auth/login",
        json={"email": "asha@example.com", "password": "wrong"},
    )
    assert bad_login.status_code == 403

    good_login = tc.post(
        "/api/auth/login",
        json={"email": "asha@example.com", "password": "password123"},
    )
    assert good_login.status_code == 200
    assert good_login.json()["user"]["email"] == "asha@example.com"

    # Unauthenticated /me rejected
    assert tc.get("/api/auth/me").status_code == 401

    headers = {"Authorization": f"Bearer {token}"}
    me = tc.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["city"] == "Bengaluru"

    # Update profile
    updated = tc.put(
        "/api/profile",
        headers=headers,
        json={
            "city": "Mumbai",
            "diet": "jain",
            "allergens": ["shellfish"],
            "default_budget": 800,
        },
    )
    assert updated.status_code == 200
    body = updated.json()
    assert body["city"] == "Mumbai"
    assert body["diet"] == "jain"
    assert body["allergens"] == ["shellfish"]
    assert body["default_budget"] == 800


def test_eval_token_contract_creates_fresh_user(client):
    tc, _ = client

    resp = tc.post(
        "/api/eval/token",
        json={
            "diet": "jain",
            "allergens": ["peanut"],
            "city": "Pune",
            "budget": 450,
        },
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert set(body.keys()) == {"token"}
    token = body["token"]

    me = tc.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    profile = me.json()
    assert profile["diet"] == "jain"
    assert profile["allergens"] == ["peanut"]
    assert profile["city"] == "Pune"
    assert profile["default_budget"] == 450

    # Calling again creates a distinct user
    resp2 = tc.post(
        "/api/eval/token",
        json={"diet": "nonveg", "allergens": [], "city": "Delhi", "budget": 900},
    )
    assert resp2.status_code == 200
    me2 = tc.get("/api/auth/me", headers={"Authorization": f"Bearer {resp2.json()['token']}"})
    assert me2.status_code == 200
    assert me2.json()["id"] != profile["id"]


def test_health_endpoint(client):
    tc, _ = client
    resp = tc.get("/api/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"
    assert resp.json()["database"] == "ok"
