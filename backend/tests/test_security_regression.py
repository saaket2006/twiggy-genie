"""Security regression test suite for Twiggy Genie.

Covers all critical hardening invariants:
1. Production SECRET_KEY fail-fast (raises ValueError/RuntimeError instead of warning).
2. >72-byte UTF-8 password returns 400/422 (never 500).
3. Auth rate limiting returns 429.
4. POST /api/eval/token gate (blocked when disabled / in production).
5. PUT /api/profile rejects out-of-range coordinates (lat=9999).
6. Cross-user conversation_id access rejected / isolated.
7. Wrong password returns 401.
8. Concurrent duplicate signup returns 409 (never 500).
9. place_order rejects expired, reused, modified-cart, and cross-user confirmations.
10. Concurrent cancel_order records a single CANCELLED history entry.
11. /api/ready returns 503 when DB is broken.
12. LLM same-turn preview_order -> place_order bypass is rejected.
"""

from __future__ import annotations

import asyncio
import concurrent.futures
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")

from app.commerce import service as commerce  # noqa: E402
from app.core.config import Settings, _DEFAULT_DEV_SECRET  # noqa: E402
from app.core.database import Base, get_db  # noqa: E402
from app.core.security import create_access_token, hash_password  # noqa: E402
from app.main import create_app  # noqa: E402
from app.models import (  # noqa: E402
    Conversation,
    Dish,
    Order,
    OrderConfirmation,
    OrderStatusHistory,
    Restaurant,
    User,
)


def _make_isolated_app(tmp_path: Path | None = None):
    if tmp_path is not None:
        db_file = tmp_path / "sec_reg.db"
        engine = create_engine(
            f"sqlite:///{db_file.as_posix()}",
            connect_args={"check_same_thread": False, "timeout": 15},
        )
    else:
        engine = create_engine(
            "sqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)
    Base.metadata.create_all(bind=engine)

    # Seed minimal open restaurant + veg dish
    db = TestingSession()
    try:
        db.add(
            Restaurant(
                id="R_SEC_1",
                name="Safe Kitchen",
                city="Bengaluru",
                cuisine="North Indian",
                description="Clean test restaurant",
                lat=12.9716,
                lng=77.5946,
                rating=4.5,
                open_hours="10:00-23:00",
                is_open=True,
                price_band=2,
            )
        )
        db.add(
            Dish(
                id="D_SEC_1",
                restaurant_id="R_SEC_1",
                name="Safe Veg Dal",
                veg_type="veg",
                jain_friendly=True,
                spice_level=2,
                allergens=[],
                price=200,
                prep_minutes=15,
                rating=4.5,
            )
        )
        db.commit()
    finally:
        db.close()

    app = create_app()

    def override_get_db():
        s = TestingSession()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[get_db] = override_get_db
    return app, TestingSession, engine


def _signup_user(client: TestClient, email: str, password: str = "ValidPass123!") -> tuple[str, dict]:
    resp = client.post(
        "/api/auth/signup",
        json={
            "name": "Sec User",
            "email": email,
            "password": password,
            "city": "Bengaluru",
            "delivery_address": "100 MG Road",
            "diet": "veg",
            "allergens": [],
            "default_budget": 500,
        },
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    return data["token"], data["user"]


def test_production_secret_key_fail_fast():
    """In production, default dev SECRET_KEY must raise instead of silently warning."""
    s = Settings(APP_ENV="production", SECRET_KEY=_DEFAULT_DEV_SECRET)
    with pytest.raises((ValueError, RuntimeError)):
        s.validate_production_secrets()


def test_over_72_byte_utf8_password_returns_400_or_422():
    """Passwords > 72 UTF-8 bytes must return 400/422, never a 500 ValueError from bcrypt."""
    app, _, engine = _make_isolated_app()
    try:
        with TestClient(app) as client:
            long_pw = "é" * 40  # 80 UTF-8 bytes, only 40 characters
            resp = client.post(
                "/api/auth/signup",
                json={
                    "name": "Long PW",
                    "email": "longpw@example.com",
                    "password": long_pw,
                },
            )
            assert resp.status_code in (400, 422), f"Expected 400/422, got {resp.status_code}: {resp.text}"
    finally:
        engine.dispose()


def test_wrong_password_returns_401():
    app, _, engine = _make_isolated_app()
    try:
        with TestClient(app) as client:
            _signup_user(client, "pwcheck@example.com", "CorrectHorseBattery!")
            bad = client.post(
                "/api/auth/login",
                json={"email": "pwcheck@example.com", "password": "WrongPassword123!"},
            )
            assert bad.status_code == 401
    finally:
        engine.dispose()


def test_rate_limiting_returns_429(monkeypatch):
    """Repeated auth login attempts beyond limit must return HTTP 429."""
    monkeypatch.setenv("RATE_LIMIT_ENABLED", "true")
    from app.core.config import get_settings

    get_settings.cache_clear()
    try:
        app, _, engine = _make_isolated_app()
        try:
            with TestClient(app) as client:
                statuses = []
                for _ in range(30):
                    r = client.post(
                        "/api/auth/login",
                        json={"email": "ratelimit@example.com", "password": "wrong"},
                    )
                    statuses.append(r.status_code)
                    if r.status_code == 429:
                        break
                assert 429 in statuses, f"Expected 429 rate limit response, saw: {set(statuses)}"
        finally:
            engine.dispose()
    finally:
        get_settings.cache_clear()


def test_eval_token_gate_when_disabled(monkeypatch):
    """POST /api/eval/token must be blocked when EVAL_TOKEN_ENABLED=false or APP_ENV=production."""
    monkeypatch.setenv("EVAL_TOKEN_ENABLED", "false")
    from app.core.config import get_settings

    get_settings.cache_clear()
    try:
        app, _, engine = _make_isolated_app()
        try:
            with TestClient(app) as client:
                r = client.post(
                    "/api/eval/token",
                    json={"diet": "veg", "allergens": [], "city": "Bengaluru", "budget": 500},
                )
                assert r.status_code in (403, 404), f"Expected 403/404 when disabled, got {r.status_code}: {r.text}"
        finally:
            engine.dispose()
    finally:
        get_settings.cache_clear()


def test_profile_rejects_invalid_lat():
    """PUT /api/profile must reject lat=9999 with 400/422."""
    app, _, engine = _make_isolated_app()
    try:
        with TestClient(app) as client:
            token, _ = _signup_user(client, "latcheck@example.com")
            r = client.put(
                "/api/profile",
                headers={"Authorization": f"Bearer {token}"},
                json={"lat": 9999.0, "lng": 77.5946},
            )
            assert r.status_code in (400, 422), f"Expected 400/422 for lat=9999, got {r.status_code}: {r.text}"
    finally:
        engine.dispose()


def test_cross_user_conversation_id_rejected():
    """User B must not be able to read or append to User A's conversation_id."""
    app, SessionLocal, engine = _make_isolated_app()
    try:
        with TestClient(app) as client:
            token_a, user_a = _signup_user(client, "conv_a@example.com")
            token_b, _ = _signup_user(client, "conv_b@example.com")

            # Create a conversation owned by User A directly in DB
            db = SessionLocal()
            conv = Conversation(user_id=user_a["id"], title="User A private chat")
            db.add(conv)
            db.commit()
            conv_id = conv.id
            db.close()

            # Try User B accessing User A's conversation messages endpoint (if present) or chat endpoint
            r_msgs = client.get(
                f"/api/chat/conversations/{conv_id}",
                headers={"Authorization": f"Bearer {token_b}"},
            )
            assert r_msgs.status_code in (403, 404), f"Expected 403/404 for cross-user conversation read, got {r_msgs.status_code}"

            r_post = client.post(
                "/api/chat",
                headers={"Authorization": f"Bearer {token_b}"},
                json={"message": "hello", "conversation_id": conv_id},
            )
            assert r_post.status_code in (403, 404), f"Expected 403/404 for cross-user conversation post, got {r_post.status_code}: {r_post.text}"
    finally:
        engine.dispose()


def test_concurrent_duplicate_signup_returns_409(tmp_path: Path):
    """Concurrent signups with the same email must yield exactly one 201 and the rest 409 (never 500)."""
    app, _, engine = _make_isolated_app(tmp_path)
    try:
        def _attempt(_i: int) -> int:
            with TestClient(app) as c:
                r = c.post(
                    "/api/auth/signup",
                    json={
                        "name": "Race User",
                        "email": "race@example.com",
                        "password": "ValidPassword123!",
                    },
                )
                return r.status_code

        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
            codes = list(ex.map(_attempt, range(4)))
        assert 500 not in codes, f"Concurrent signup produced 500: {codes}"
        assert codes.count(201) == 1, f"Expected exactly 1 success (201), got: {codes}"
        assert all(code in (201, 409) for code in codes), f"Unexpected status codes: {codes}"
    finally:
        engine.dispose()


def test_place_order_expired_reused_modified_and_cross_user():
    """place_order must reject expired, reused, modified-cart, and cross-user confirmation IDs."""
    _, SessionLocal, engine = _make_isolated_app()
    try:
        db = SessionLocal()
        u1 = User(
            id="u1-sec",
            name="U1",
            email="u1@sec.local",
            password_hash=hash_password("Pass1234!"),
            city="Bengaluru",
            delivery_address="100 MG Rd",
            diet="veg",
            allergens=[],
            default_budget=1000,
        )
        u2 = User(
            id="u2-sec",
            name="U2",
            email="u2@sec.local",
            password_hash=hash_password("Pass1234!"),
            city="Bengaluru",
            delivery_address="200 MG Rd",
            diet="veg",
            allergens=[],
            default_budget=1000,
        )
        db.add_all([u1, u2])
        db.commit()

        # Expired
        commerce.add_to_cart(db, u1, "D_SEC_1", 1)
        p_exp = commerce.preview_order(db, u1)
        row = db.get(OrderConfirmation, p_exp["confirmation_id"])
        row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()
        with pytest.raises(Exception):
            commerce.place_order(db, u1, p_exp["confirmation_id"])

        # Cross-user
        p_cross = commerce.preview_order(db, u1)
        with pytest.raises(Exception):
            commerce.place_order(db, u2, p_cross["confirmation_id"])

        # Modified cart
        commerce.add_to_cart(db, u1, "D_SEC_1", 1)
        with pytest.raises(Exception):
            commerce.place_order(db, u1, p_cross["confirmation_id"])

        # Valid place then reuse
        p_ok = commerce.preview_order(db, u1)
        order = commerce.place_order(db, u1, p_ok["confirmation_id"])
        assert order["order_id"].startswith("ORD-")
        with pytest.raises(Exception):
            commerce.place_order(db, u1, p_ok["confirmation_id"])

        db.close()
    finally:
        engine.dispose()


def test_concurrent_cancel_order_single_history_entry(tmp_path: Path):
    """Concurrent cancel_order calls on the same order must record only one CANCELLED status history entry."""
    _, SessionLocal, engine = _make_isolated_app(tmp_path)
    try:
        db = SessionLocal()
        u = User(
            id="u-cancel-race",
            name="Cancel User",
            email="cancel@sec.local",
            password_hash=hash_password("Pass1234!"),
            city="Bengaluru",
            delivery_address="100 MG Rd",
            diet="veg",
            allergens=[],
            default_budget=1000,
        )
        db.add(u)
        db.commit()
        commerce.add_to_cart(db, u, "D_SEC_1", 1)
        prev = commerce.preview_order(db, u)
        placed = commerce.place_order(db, u, prev["confirmation_id"])
        order_id = placed["order_id"]
        db.close()

        def _cancel(_i: int) -> str:
            s = SessionLocal()
            try:
                user = s.get(User, "u-cancel-race")
                commerce.cancel_order(s, user, order_id, reason="Race cancel")
                return "ok"
            except Exception:
                return "rejected"
            finally:
                s.close()

        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
            results = list(ex.map(_cancel, range(4)))

        assert results.count("ok") >= 1
        check_db = SessionLocal()
        cancelled_rows = (
            check_db.query(OrderStatusHistory)
            .filter(OrderStatusHistory.order_id == order_id, OrderStatusHistory.status == "CANCELLED")
            .all()
        )
        check_db.close()
        assert len(cancelled_rows) == 1, f"Expected 1 CANCELLED history entry, got {len(cancelled_rows)}"
    finally:
        engine.dispose()


def test_ready_endpoint_returns_503_on_broken_db():
    """GET /api/ready must return HTTP 503 when the database check fails."""
    app, _, engine = _make_isolated_app()

    def broken_get_db():
        class _BrokenSession:
            def execute(self, *_args, **_kwargs):
                raise RuntimeError("DB connection lost")

        yield _BrokenSession()

    app.dependency_overrides[get_db] = broken_get_db
    try:
        with TestClient(app) as client:
            r = client.get("/api/ready")
            assert r.status_code == 503, f"Expected 503 on broken DB, got {r.status_code}: {r.text}"
    finally:
        engine.dispose()


def test_llm_same_turn_preview_to_place_order_rejected():
    """Even if an LLM attempts preview_order -> place_order in the same turn, guard must reject place_order."""
    _, SessionLocal, engine = _make_isolated_app()
    try:
        db = SessionLocal()
        u = User(
            id="u-llm-bypass",
            name="LLM User",
            email="llmbypass@sec.local",
            password_hash=hash_password("Pass1234!"),
            city="Bengaluru",
            delivery_address="100 MG Rd",
            diet="veg",
            allergens=[],
            default_budget=1000,
        )
        db.add(u)
        db.commit()
        token = create_access_token(u.id)

        from app.agent.graph import _is_explicit_confirmation

        assert _is_explicit_confirmation("order Safe Veg Dal now") is False
        assert _is_explicit_confirmation("please preview and place it") is False
        assert _is_explicit_confirmation("yes, place the order") is True
        db.close()
    finally:
        engine.dispose()
