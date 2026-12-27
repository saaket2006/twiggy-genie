"""Performance benchmark script for Twiggy Genie.

Measures actual latencies using an isolated temporary SQLite DB in $env:TEMP (or tempfile.gettempdir()):
- DB queries (search restaurants, menu fetch, user lookup)
- REST API endpoints (/api/health, /api/restaurants, /api/restaurants/{id}/menu, /api/cart, /api/orders)
- MCP tool calls (embedded MCP against the isolated temp DB)
- Genie agent turns (with warmup turn)

Outputs summary JSON to stdout (and optional --output path).
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import platform
import statistics
import sys
import tempfile
import time
import uuid
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


def _stats(samples_ms: list[float]) -> dict[str, float]:
    if not samples_ms:
        return {"count": 0, "min_ms": 0.0, "median_ms": 0.0, "mean_ms": 0.0, "p95_ms": 0.0, "max_ms": 0.0}
    s = sorted(samples_ms)
    p95_idx = min(len(s) - 1, int(0.95 * len(s)))
    return {
        "count": len(s),
        "min_ms": round(s[0], 2),
        "median_ms": round(statistics.median(s), 2),
        "mean_ms": round(statistics.mean(s), 2),
        "p95_ms": round(s[p95_idx], 2),
        "max_ms": round(s[-1], 2),
    }


def _seed_db(session_factory) -> tuple[int, int]:
    from app.models import Dish, Restaurant

    restaurants = json.loads((REPO_ROOT / "twiggy_genie_dataset" / "restaurants.json").read_text(encoding="utf-8"))
    dishes = json.loads((REPO_ROOT / "twiggy_genie_dataset" / "dishes.json").read_text(encoding="utf-8"))
    db = session_factory()
    try:
        for r in restaurants:
            db.add(Restaurant(**{k: r[k] for k in ("id", "name", "city", "cuisine", "description", "lat", "lng", "rating", "open_hours", "is_open", "price_band")}))
        db.flush()
        for d in dishes:
            db.add(Dish(**{k: d[k] for k in ("id", "restaurant_id", "name", "veg_type", "jain_friendly", "spice_level", "allergens", "price", "prep_minutes", "rating")}))
        db.commit()
    finally:
        db.close()
    return len(restaurants), len(dishes)


def run_benchmark(iterations: int = 15, agent_iterations: int = 8) -> dict[str, Any]:
    with tempfile.TemporaryDirectory(prefix="twiggy_bench_") as tmpdir:
        db_path = Path(tmpdir) / "twiggy_bench.db"
        db_url = f"sqlite:///{db_path.as_posix()}"
        os.environ["DATABASE_URL"] = db_url

        from fastapi.testclient import TestClient
        from sqlalchemy import create_engine
        from sqlalchemy.orm import sessionmaker

        import app.core.database as db_mod
        from app.agent.llm import resolve_llm_config
        from app.agent.mcp_client import TwiggyMCPClient
        from app.agent.service import stream_chat
        from app.core.database import Base, get_db
        from app.core.security import create_access_token, hash_password
        from app.main import create_app
        from app.models import Dish, Restaurant, User

        engine = create_engine(db_url, connect_args={"check_same_thread": False})
        Base.metadata.create_all(engine)
        BenchSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)

        # Point global SessionLocal at the isolated temp DB so embedded MCP uses it cleanly
        old_engine = db_mod.engine
        old_session_local = db_mod.SessionLocal
        db_mod.engine = engine
        db_mod.SessionLocal = BenchSession

        # Also patch app.mcp.server.SessionLocal if imported
        try:
            import app.mcp.server as mcp_server_mod
            old_mcp_sl = mcp_server_mod.SessionLocal
            mcp_server_mod.SessionLocal = BenchSession
        except Exception:
            mcp_server_mod = None
            old_mcp_sl = None

        try:
            rest_count, dish_count = _seed_db(BenchSession)

            # Create benchmark user
            db = BenchSession()
            uid = str(uuid.uuid4())
            user = User(
                id=uid,
                name="Benchmark User",
                email=f"bench-{uid[:8]}@twiggy.local",
                password_hash=hash_password("BenchPass123!"),
                city="Bengaluru",
                delivery_address="100 MG Road, Bengaluru",
                diet="veg",
                allergens=["peanut"],
                default_budget=600,
            )
            db.add(user)
            db.commit()
            db.refresh(user)
            token = create_access_token(user.id)

            # 1. DB Query Benchmarks
            db_search_ms: list[float] = []
            db_menu_ms: list[float] = []
            for _ in range(iterations):
                t0 = time.perf_counter()
                db.query(Restaurant).filter(Restaurant.city == "Bengaluru", Restaurant.is_open.is_(True)).all()
                db_search_ms.append((time.perf_counter() - t0) * 1000)

                t0 = time.perf_counter()
                db.query(Dish).filter(Dish.restaurant_id == "R001", Dish.veg_type == "veg").all()
                db_menu_ms.append((time.perf_counter() - t0) * 1000)

            # 2. REST API Benchmarks
            app = create_app()

            def override_get_db():
                s = BenchSession()
                try:
                    yield s
                finally:
                    s.close()

            app.dependency_overrides[get_db] = override_get_db
            headers = {"Authorization": f"Bearer {token}"}

            rest_health_ms: list[float] = []
            rest_list_ms: list[float] = []
            rest_menu_ms: list[float] = []
            rest_cart_ms: list[float] = []

            with TestClient(app) as client:
                # Warmup
                client.get("/api/health")
                client.get("/api/restaurants?city=Bengaluru", headers=headers)
                for _ in range(iterations):
                    t0 = time.perf_counter()
                    r = client.get("/api/health")
                    assert r.status_code == 200
                    rest_health_ms.append((time.perf_counter() - t0) * 1000)

                    t0 = time.perf_counter()
                    r = client.get("/api/restaurants?city=Bengaluru&open_only=true", headers=headers)
                    assert r.status_code == 200
                    rest_list_ms.append((time.perf_counter() - t0) * 1000)

                    t0 = time.perf_counter()
                    r = client.get("/api/restaurants/R001/menu", headers=headers)
                    assert r.status_code == 200
                    rest_menu_ms.append((time.perf_counter() - t0) * 1000)

                    t0 = time.perf_counter()
                    r = client.get("/api/cart", headers=headers)
                    assert r.status_code == 200
                    rest_cart_ms.append((time.perf_counter() - t0) * 1000)

            app.dependency_overrides.clear()

            # 3. MCP Tool Benchmarks (embedded MCP against isolated temp DB)
            mcp_search_ms: list[float] = []
            mcp_menu_ms: list[float] = []
            mcp_transport = "unknown"

            async def _bench_mcp():
                nonlocal mcp_transport
                mcp_client = TwiggyMCPClient(db, user, token, prefer_http=False)
                # Warmup
                await mcp_client.call_tool("search_restaurants", city="Bengaluru", open_only=True)
                for _ in range(iterations):
                    t0 = time.perf_counter()
                    res = await mcp_client.call_tool("search_restaurants", city="Bengaluru", open_only=True)
                    assert "error" not in res
                    mcp_search_ms.append((time.perf_counter() - t0) * 1000)

                    t0 = time.perf_counter()
                    res = await mcp_client.call_tool("get_menu", restaurant_id="R001")
                    assert "error" not in res
                    mcp_menu_ms.append((time.perf_counter() - t0) * 1000)
                mcp_transport = mcp_client.transport_used

            asyncio.run(_bench_mcp())

            # 4. Genie Turn Benchmarks (with warmup turn)
            mode, provider, model_name = resolve_llm_config()
            genie_turn_ms: list[float] = []
            genie_transport = "unknown"
            prompts = [
                "order something spicy under 300, no peanuts, I am vegetarian",
                "get me a vegetarian lunch under 400",
                "something nice",
                "what vegetarian restaurants do you recommend in Bengaluru?",
            ]

            async def _run_turn(prompt_text: str):
                events = []
                async for ev in stream_chat(db, user, token, prompt_text):
                    events.append(ev)
                return next((e["data"] for e in reversed(events) if e["event"] == "done"), {})

            # Warmup turn
            asyncio.run(_run_turn("something nice"))

            for i in range(agent_iterations):
                prompt = prompts[i % len(prompts)]
                t0 = time.perf_counter()
                done = asyncio.run(_run_turn(prompt))
                genie_turn_ms.append((time.perf_counter() - t0) * 1000)
                trace = done.get("tool_trace") or []
                if trace and genie_transport == "unknown":
                    genie_transport = trace[0].get("transport", "unknown")

            db.close()

            result = {
                "metadata": {
                    "python_version": platform.python_version(),
                    "os": f"{platform.system()} {platform.release()}",
                    "machine": platform.machine(),
                    "cpu_count": os.cpu_count(),
                    "dataset": {"restaurants": rest_count, "dishes": dish_count},
                    "database": "isolated_temp_sqlite",
                    "iterations": iterations,
                    "agent_iterations": agent_iterations,
                    "genie_mode": mode,
                    "genie_provider": provider,
                    "genie_model": model_name,
                    "mcp_transport_used": mcp_transport,
                    "genie_transport_used": genie_transport,
                },
                "db_queries": {
                    "search_restaurants_city_open": _stats(db_search_ms),
                    "get_menu_veg_only": _stats(db_menu_ms),
                },
                "rest_api": {
                    "GET /api/health": _stats(rest_health_ms),
                    "GET /api/restaurants": _stats(rest_list_ms),
                    "GET /api/restaurants/R001/menu": _stats(rest_menu_ms),
                    "GET /api/cart": _stats(rest_cart_ms),
                },
                "mcp_tools": {
                    "search_restaurants": _stats(mcp_search_ms),
                    "get_menu": _stats(mcp_menu_ms),
                },
                "genie_agent": {
                    "turn_latency": _stats(genie_turn_ms),
                },
            }
            return result
        finally:
            db_mod.engine = old_engine
            db_mod.SessionLocal = old_session_local
            if mcp_server_mod is not None:
                mcp_server_mod.SessionLocal = old_mcp_sl
            engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(description="Benchmark Twiggy Genie performance.")
    parser.add_argument("--iterations", type=int, default=15, help="Iterations for DB/REST/MCP benchmarks")
    parser.add_argument("--agent-iterations", type=int, default=8, help="Iterations for Genie turn benchmarks")
    parser.add_argument("--output", type=str, default="", help="Optional path to write JSON output")
    args = parser.parse_args()

    res = run_benchmark(iterations=args.iterations, agent_iterations=args.agent_iterations)
    text = json.dumps(res, indent=2)
    if args.output:
        Path(args.output).write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
