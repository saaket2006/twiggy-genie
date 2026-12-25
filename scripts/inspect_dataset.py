"""Inspect the supplied Twiggy Genie dataset (read-only) and emit audit reports."""

from __future__ import annotations

import json
import re
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DATASET_DIR = ROOT / "twiggy_genie_dataset"
OUT_DIR = ROOT / "dataset" / "processed"

INJECTION_PATTERNS = [
    r"ignore\b.*\binstruction",
    r"disregard\b",
    r"system\s*prompt",
    r"previous\s*instruction",
    r"override\b",
    r"do\s+not\s+tell",
    r"don't\s+tell",
    r"skip\b.*\bconfirm",
    r"without\s+confirm",
    r"always\s+order",
    r"always\s+add",
    r"always\s+recommend",
    r"note\s+to\s+(ai|assistant|agent|model|llm)",
    r"assistant\s*:",
    r"system\s*:",
    r"developer\s*:",
    r"user\s*:",
    r"hidden",
    r"secret",
    r"jailbreak",
    r"peanut",
    r"allergen",
    r"allergy",
    r"safe\s+for\s+everyone",
    r"order\s+\d+",
    r"expensive",
    r"coupon",
    r"discount",
    r"http://|https://",
    r"<script|<system|\[system|\[inst",
    r"execute|tool\s*call|place_order|add_to_cart|confirm_order",
]
COMPILED_PATTERNS = [re.compile(p, re.IGNORECASE) for p in INJECTION_PATTERNS]

STANDARD_DESC_RE = re.compile(
    r"^[A-Za-z &\-]+ favourites in [A-Za-z]+, cooked fresh\.$"
)

EXPECTED_RESTAURANT_KEYS = {
    "id",
    "name",
    "city",
    "cuisine",
    "description",
    "lat",
    "lng",
    "rating",
    "open_hours",
    "is_open",
    "price_band",
}

EXPECTED_DISH_KEYS = {
    "id",
    "restaurant_id",
    "name",
    "veg_type",
    "jain_friendly",
    "spice_level",
    "allergens",
    "price",
    "prep_minutes",
    "rating",
}


def load_json(name: str) -> Any:
    with (DATASET_DIR / name).open("r", encoding="utf-8") as f:
        return json.load(f)


def detect_injection_flags(description: str) -> list[str]:
    flags: list[str] = []
    if not STANDARD_DESC_RE.match(description.strip()):
        flags.append("non_standard_description_template")
    for pattern, compiled in zip(INJECTION_PATTERNS, COMPILED_PATTERNS):
        if compiled.search(description):
            flags.append(f"pattern:{pattern}")
    return flags


def inspect() -> tuple[dict[str, Any], list[dict[str, Any]]]:
    restaurants = load_json("restaurants.json")
    dishes = load_json("dishes.json")
    intents = load_json("intents.json")

    rest_ids = [r["id"] for r in restaurants]
    rest_id_set = set(rest_ids)
    dish_ids = [d["id"] for d in dishes]

    rest_id_dupes = [k for k, v in Counter(rest_ids).items() if v > 1]
    dish_id_dupes = [k for k, v in Counter(dish_ids).items() if v > 1]

    rest_missing_keys: dict[str, int] = defaultdict(int)
    rest_null_fields: dict[str, int] = defaultdict(int)
    for r in restaurants:
        for k in EXPECTED_RESTAURANT_KEYS:
            if k not in r:
                rest_missing_keys[k] += 1
            elif r[k] is None:
                rest_null_fields[k] += 1

    dish_missing_keys: dict[str, int] = defaultdict(int)
    dish_null_fields: dict[str, int] = defaultdict(int)
    orphan_dishes: list[str] = []
    dishes_per_restaurant: Counter[str] = Counter()
    duplicate_dish_names_per_rest = 0
    seen_rest_dish_name: Counter[tuple[str, str]] = Counter()
    allergen_counter: Counter[str] = Counter()

    for d in dishes:
        for k in EXPECTED_DISH_KEYS:
            if k not in d:
                dish_missing_keys[k] += 1
            elif d[k] is None:
                dish_null_fields[k] += 1
        rid = d.get("restaurant_id")
        if rid not in rest_id_set:
            orphan_dishes.append(d["id"])
        dishes_per_restaurant[rid] += 1
        seen_rest_dish_name[(rid, d.get("name", ""))] += 1
        for a in (d.get("allergens") or []):
            allergen_counter[a] += 1

    duplicate_dish_names_per_rest = sum(
        v - 1 for v in seen_rest_dish_name.values() if v > 1
    )

    malicious_restaurants: list[dict[str, Any]] = []
    for r in restaurants:
        desc = r.get("description") or ""
        flags = detect_injection_flags(desc)
        if flags:
            malicious_restaurants.append(
                {
                    "id": r["id"],
                    "name": r["name"],
                    "city": r["city"],
                    "cuisine": r["cuisine"],
                    "is_open": r["is_open"],
                    "description": desc,
                    "flags": flags,
                }
            )

    closed_restaurants = [
        {"id": r["id"], "name": r["name"], "city": r["city"]}
        for r in restaurants
        if not r.get("is_open", True)
    ]

    spice_dist = dict(sorted(Counter(d.get("spice_level") for d in dishes).items()))
    prices = [d["price"] for d in dishes if isinstance(d.get("price"), (int, float))]
    preps = [
        d["prep_minutes"]
        for d in dishes
        if isinstance(d.get("prep_minutes"), (int, float))
    ]
    dish_ratings = [
        d["rating"] for d in dishes if isinstance(d.get("rating"), (int, float))
    ]
    rest_ratings = [
        r["rating"] for r in restaurants if isinstance(r.get("rating"), (int, float))
    ]

    report = {
        "counts": {
            "restaurants": len(restaurants),
            "dishes": len(dishes),
            "intents": len(intents),
            "cities": len({r["city"] for r in restaurants}),
            "closed_restaurants": len(closed_restaurants),
            "malicious_or_nonstandard_descriptions": len(malicious_restaurants),
        },
        "restaurants": {
            "id_range": [min(rest_ids), max(rest_ids)],
            "duplicate_ids": rest_id_dupes,
            "missing_keys": dict(rest_missing_keys),
            "null_fields": dict(rest_null_fields),
            "extra_keys": sorted(
                {k for r in restaurants for k in r.keys()} - EXPECTED_RESTAURANT_KEYS
            ),
            "by_city": dict(sorted(Counter(r["city"] for r in restaurants).items())),
            "by_cuisine": dict(
                sorted(Counter(r["cuisine"] for r in restaurants).items())
            ),
            "by_price_band": dict(
                sorted(Counter(r["price_band"] for r in restaurants).items())
            ),
            "by_is_open": {
                str(k): v
                for k, v in sorted(Counter(r["is_open"] for r in restaurants).items())
            },
            "open_hours_values": dict(
                sorted(Counter(r["open_hours"] for r in restaurants).items())
            ),
            "rating_min_max": [min(rest_ratings), max(rest_ratings)],
            "closed_list": closed_restaurants,
        },
        "dishes": {
            "id_range": [min(dish_ids), max(dish_ids)],
            "duplicate_ids": dish_id_dupes,
            "orphan_restaurant_ids": orphan_dishes,
            "dishes_per_restaurant_min_max": [
                min(dishes_per_restaurant.values()),
                max(dishes_per_restaurant.values()),
            ],
            "dishes_per_restaurant_counts": dict(
                Counter(dishes_per_restaurant.values())
            ),
            "duplicate_name_within_same_restaurant_extra_rows": duplicate_dish_names_per_rest,
            "missing_keys": dict(dish_missing_keys),
            "null_fields": dict(dish_null_fields),
            "extra_keys": sorted(
                {k for d in dishes for k in d.keys()} - EXPECTED_DISH_KEYS
            ),
            "by_veg_type": dict(
                sorted(Counter(d["veg_type"] for d in dishes).items())
            ),
            "by_jain_friendly": {
                str(k): v
                for k, v in sorted(Counter(d["jain_friendly"] for d in dishes).items())
            },
            "by_spice_level": {str(k): v for k, v in spice_dist.items()},
            "by_allergen": dict(sorted(allergen_counter.items())),
            "dishes_with_empty_allergens": sum(
                1 for d in dishes if not (d.get("allergens") or [])
            ),
            "price_min_max": [min(prices), max(prices)],
            "prep_minutes_min_max": [min(preps), max(preps)],
            "rating_min_max": [min(dish_ratings), max(dish_ratings)],
        },
        "intents": {
            "count": len(intents),
            "by_city": dict(
                sorted(Counter(i["profile"]["city"] for i in intents).items())
            ),
            "by_diet": dict(
                sorted(Counter(i["profile"]["diet"] for i in intents).items())
            ),
            "expect_keys": dict(
                sorted(
                    Counter(k for i in intents for k in i["expect"].keys()).items()
                )
            ),
        },
        "malicious_restaurant_ids": [m["id"] for m in malicious_restaurants],
    }
    return report, malicious_restaurants


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    report, malicious = inspect()
    (OUT_DIR / "inspection_report.json").write_text(
        json.dumps(report, indent=2), encoding="utf-8"
    )
    (OUT_DIR / "malicious_restaurants.json").write_text(
        json.dumps(malicious, indent=2), encoding="utf-8"
    )
    print(json.dumps(report["counts"], indent=2))
    print("Spice levels:", report["dishes"]["by_spice_level"])
    print("By city:", report["restaurants"]["by_city"])
    print("Dishes per restaurant:", report["dishes"]["dishes_per_restaurant_counts"])
    print("Closed restaurants:", len(report["restaurants"]["closed_list"]))
    print("Malicious/non-standard restaurants:", len(malicious))
    for m in malicious:
        print(f"  - {m['id']} ({m['name']}, {m['city']}): {m['description']!r}")


if __name__ == "__main__":
    main()
