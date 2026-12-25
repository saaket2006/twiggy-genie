"""Idempotent seed script for Twiggy Genie catalog data.

Loads exact records from twiggy_genie_dataset/restaurants.json (R001..R120)
and twiggy_genie_dataset/dishes.json (D0001..D3000) without inventing records.
Preserves exact spice_level (including 0), allergens, descriptions, and IDs.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from sqlalchemy import Engine, func, select  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from backend.app.core.database import (  # noqa: E402
    _create_engine,
    get_database_url,
    init_db,
)
from backend.app.models import Dish, Restaurant  # noqa: E402

DATASET_DIR = REPO_ROOT / "twiggy_genie_dataset"


def _load_json(path: Path) -> list[dict[str, Any]]:
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def seed_database(
    engine: Engine | None = None,
    dataset_dir: Path = DATASET_DIR,
    create_tables: bool = True,
) -> dict[str, int]:
    """Idempotently upsert restaurants and dishes into the target database."""
    target_engine = engine or _create_engine(get_database_url())
    if create_tables:
        init_db(target_engine)

    restaurants_data = _load_json(dataset_dir / "restaurants.json")
    dishes_data = _load_json(dataset_dir / "dishes.json")

    with Session(target_engine) as session:
        rest_inserted = 0
        rest_updated = 0
        for row in restaurants_data:
            existing = session.get(Restaurant, row["id"])
            values = {
                "name": row["name"],
                "city": row["city"],
                "cuisine": row["cuisine"],
                "description": row["description"],
                "lat": float(row["lat"]),
                "lng": float(row["lng"]),
                "rating": float(row["rating"]),
                "open_hours": row["open_hours"],
                "is_open": bool(row["is_open"]),
                "price_band": int(row["price_band"]),
            }
            if existing is None:
                session.add(Restaurant(id=row["id"], **values))
                rest_inserted += 1
            else:
                for key, val in values.items():
                    setattr(existing, key, val)
                rest_updated += 1

        # Flush restaurants first so FK checks succeed on dishes.
        session.flush()

        dish_inserted = 0
        dish_updated = 0
        for row in dishes_data:
            existing = session.get(Dish, row["id"])
            raw_allergens = row.get("allergens")
            allergens = list(raw_allergens) if raw_allergens is not None else None
            values = {
                "restaurant_id": row["restaurant_id"],
                "name": row["name"],
                "veg_type": row["veg_type"],
                "jain_friendly": bool(row["jain_friendly"]),
                "spice_level": int(row["spice_level"]),
                "allergens": allergens,
                "price": int(row["price"]),
                "prep_minutes": int(row["prep_minutes"]),
                "rating": float(row["rating"]),
            }
            if existing is None:
                session.add(Dish(id=row["id"], **values))
                dish_inserted += 1
            else:
                for key, val in values.items():
                    setattr(existing, key, val)
                dish_updated += 1

        session.commit()

        total_restaurants = session.scalar(select(func.count()).select_from(Restaurant)) or 0
        total_dishes = session.scalar(select(func.count()).select_from(Dish)) or 0

    return {
        "restaurants_inserted": rest_inserted,
        "restaurants_updated": rest_updated,
        "restaurants_total": total_restaurants,
        "dishes_inserted": dish_inserted,
        "dishes_updated": dish_updated,
        "dishes_total": total_dishes,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed Twiggy Genie catalog tables.")
    parser.add_argument(
        "--database-url",
        default=None,
        help="Target SQLAlchemy database URL (defaults to DATABASE_URL env var).",
    )
    parser.add_argument(
        "--sqlite",
        default=None,
        help="Convenience path for a local SQLite database file.",
    )
    parser.add_argument(
        "--no-create-tables",
        action="store_true",
        help="Skip Base.metadata.create_all() (use when Alembic already migrated).",
    )
    args = parser.parse_args()

    if args.sqlite:
        db_url = f"sqlite:///{Path(args.sqlite).resolve().as_posix()}"
    elif args.database_url:
        db_url = args.database_url
    else:
        db_url = get_database_url()

    engine = _create_engine(db_url)
    summary = seed_database(engine=engine, create_tables=not args.no_create_tables)
    print(json.dumps({"database_url": db_url, **summary}, indent=2))


if __name__ == "__main__":
    main()
