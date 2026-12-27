"""Tests for database schema, Alembic migration, and idempotent seeding."""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.app.core.database import _create_engine
from backend.app.models import Cart, CartItem, Dish, Restaurant, User
from scripts.seed_db import DATASET_DIR, seed_database

BACKEND_DIR = Path(__file__).resolve().parents[1]


def _alembic_upgrade(db_url: str) -> None:
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    cfg.set_main_option("sqlalchemy.url", db_url)
    command.upgrade(cfg, "head")


def test_migration_and_idempotent_seed(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    db_path = tmp_path / "test_twiggy.db"
    db_url = f"sqlite:///{db_path.as_posix()}"
    monkeypatch.setenv("DATABASE_URL", db_url)

    _alembic_upgrade(db_url)
    engine = _create_engine(db_url)

    first = seed_database(engine=engine, create_tables=False)
    assert first["restaurants_inserted"] == 120
    assert first["restaurants_total"] == 120
    assert first["dishes_inserted"] == 3000
    assert first["dishes_total"] == 3000

    # Second run must be completely idempotent (zero inserts, zero unnecessary writes).
    second = seed_database(engine=engine, create_tables=False)
    assert second["restaurants_inserted"] == 0
    assert second["restaurants_updated"] == 0
    assert second["restaurants_skipped"] == 120
    assert second["restaurants_total"] == 120
    assert second["dishes_inserted"] == 0
    assert second["dishes_updated"] == 0
    assert second["dishes_skipped"] == 3000
    assert second["dishes_total"] == 3000

    expected_dishes = json.loads((DATASET_DIR / "dishes.json").read_text(encoding="utf-8"))
    expected_spice = Counter(int(d["spice_level"]) for d in expected_dishes)

    with Session(engine) as session:
        # 6 cities, 20 restaurants each.
        city_counts = dict(
            session.execute(
                select(Restaurant.city, func.count(Restaurant.id)).group_by(Restaurant.city)
            ).all()
        )
        assert len(city_counts) == 6
        assert all(count == 20 for count in city_counts.values())

        # Exact 25 dishes per restaurant, zero orphans.
        dish_counts = dict(
            session.execute(
                select(Dish.restaurant_id, func.count(Dish.id)).group_by(Dish.restaurant_id)
            ).all()
        )
        assert len(dish_counts) == 120
        assert all(count == 25 for count in dish_counts.values())

        # Exact spice levels preserved including 0.
        actual_spice = Counter(
            level for (level,) in session.execute(select(Dish.spice_level)).all()
        )
        assert actual_spice == expected_spice
        assert actual_spice[0] == 430

        # Spot-check exact IDs referenced by dataset README.
        r001 = session.get(Restaurant, "R001")
        d0001 = session.get(Dish, "D0001")
        assert r001 is not None and r001.name == "Chaat Hub 1"
        assert d0001 is not None and d0001.restaurant_id == "R001"

        # Closed restaurants preserved.
        closed_ids = {
            rid
            for (rid,) in session.execute(
                select(Restaurant.id).where(Restaurant.is_open.is_(False))
            ).all()
        }
        assert closed_ids == {
            "R013",
            "R026",
            "R039",
            "R052",
            "R065",
            "R078",
            "R091",
            "R104",
            "R117",
        }


def test_cart_item_constraints_and_fk_integrity(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    db_path = tmp_path / "test_constraints.db"
    db_url = f"sqlite:///{db_path.as_posix()}"
    monkeypatch.setenv("DATABASE_URL", db_url)

    _alembic_upgrade(db_url)
    engine = _create_engine(db_url)
    seed_database(engine=engine, create_tables=False)

    with Session(engine) as session:
        user = User(
            name="Test User",
            email="test@twiggy.local",
            password_hash="hashed",
            city="Bengaluru",
            diet="veg",
            allergens=["peanut"],
        )
        session.add(user)
        session.flush()

        cart = Cart(user_id=user.id, restaurant_id="R001")
        session.add(cart)
        session.flush()

        # Check constraint: quantity >= 1
        session.add(CartItem(cart_id=cart.id, dish_id="D0001", quantity=0))
        with pytest.raises(IntegrityError):
            session.flush()
        session.rollback()

        # Valid insert followed by duplicate (cart_id, dish_id) must fail.
        user = User(
            name="Test User",
            email="test2@twiggy.local",
            password_hash="hashed",
        )
        session.add(user)
        session.flush()
        cart = Cart(user_id=user.id, restaurant_id="R001")
        session.add(cart)
        session.flush()
        session.add(CartItem(cart_id=cart.id, dish_id="D0001", quantity=1))
        session.flush()
        session.add(CartItem(cart_id=cart.id, dish_id="D0001", quantity=2))
        with pytest.raises(IntegrityError):
            session.flush()
        session.rollback()
