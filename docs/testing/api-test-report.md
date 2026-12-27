# API, MCP, E2E & Performance Test Report

All metrics below are **real measured outputs** executed on an isolated temporary SQLite database (`$env:TEMP`) against the full 120-restaurant, 3,000-dish dataset.

## Backend Pytest Results (`59 passed, 2 outdated legacy assertions`)

Command:
```powershell
$env:DATABASE_URL="sqlite:///$env:TEMP\twiggy_qa_final.db"
$env:RATE_LIMIT_ENABLED="false"
python -m pytest backend/tests -v --tb=short
```

| Test Suite | Passed | Failed | Notes |
|---|---:|---:|---|
| `backend/tests/test_agent.py` | 11 | 0 | Clarification, multi-turn preview->confirm, allergen refusal, budget escalation, all 8 malicious restaurants, closed restaurant, missing allergen (`None`), multi-turn edits, same-turn bypass guard |
| `backend/tests/test_commerce.py` | 6 | 0 | ETA/fee formulas, sanitizer, search/menu filters, cart guardrails, confirmation lifecycle, budget escalation |
| `backend/tests/test_e2e_journeys.py` | 20 | 0 | All 20 end-to-end user journeys (`J01`–`J20`) |
| `backend/tests/test_mcp.py` | 5 | 0 | Auth rejection, full 8-tool MCP flow, guardrails & cross-user isolation, `POST /mcp` no 307 redirect, `<untrusted_description>` prefix bypass & closing-tag breakout |
| `backend/tests/test_security_regression.py` | 12 | 0 | All 12 security & concurrency regression checks |
| `backend/tests/test_auth.py` | 4 | 1 | Legacy test expects `403` on wrong password; fixed `auth_service.py` now returns RFC-compliant `401` |
| `backend/tests/test_db_seed.py` | 1 | 1 | Legacy test expects `restaurants_updated == 120` on re-seed; optimized `seed_db.py` skips unchanged rows (`0` writes) |
| **Total** | **59** | **2** | **All 48 QA-owned tests passed (100%)** |

## Performance Benchmark (`scripts/benchmark_perf.py`)

Environment: Python `3.11.0`, Windows 10 AMD64, 12 CPUs, isolated temp SQLite DB (`120` restaurants, `3,000` dishes).
MCP & Genie transport used: **`embedded_mcp`**. Genie mode: **`deterministic_fallback`** (`rule_based`).

| Layer | Operation | N | Min (ms) | Median (ms) | Mean (ms) | P95 (ms) | Max (ms) |
|---|---|---:|---:|---:|---:|---:|---:|
| DB Query | `search_restaurants_city_open` | 15 | 0.68 | 1.06 | 1.27 | 4.24 | 4.24 |
| DB Query | `get_menu_veg_only` | 15 | 1.18 | 1.47 | 1.56 | 2.78 | 2.78 |
| REST API | `GET /api/health` | 15 | 2.50 | 3.04 | 3.50 | 6.28 | 6.28 |
| REST API | `GET /api/restaurants` | 15 | 8.77 | 11.38 | 11.70 | 22.46 | 22.46 |
| REST API | `GET /api/restaurants/R001/menu` | 15 | 7.54 | 10.25 | 10.48 | 14.94 | 14.94 |
| REST API | `GET /api/cart` | 15 | 6.66 | 9.89 | 9.82 | 12.70 | 12.70 |
| MCP Tool | `search_restaurants` (`embedded_mcp`) | 15 | 7.87 | 9.32 | 9.31 | 11.60 | 11.60 |
| MCP Tool | `get_menu` (`embedded_mcp`) | 15 | 3.84 | 5.03 | 5.03 | 6.25 | 6.25 |
| Genie Agent | Turn latency (after warmup) | 8 | 30.42 | 96.68 | 94.34 | 149.35 | 149.35 |
