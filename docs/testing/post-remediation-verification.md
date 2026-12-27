# Twiggy Genie — Independent Post-Remediation Verification Report

**Date:** 2026-12-25  
**Scope:** Independent verification of the repository after the 8-agent remediation swarm.  
**Constraints honoured:** No source files modified, no tests changed, no security controls weakened, no git commit/push performed. Temporary verification databases were created exclusively under `$env:TEMP` and deleted after execution.

---

## 1. Verification Matrix

| Area | Status | Independently Reproduced Evidence |
|---|---|---|
| Repository integrity (`git status` / `git diff --stat`) | **VERIFIED** | 56 modified tracked files (`+3740 / -953`), 0 deleted files, clean intentional untracked files only; no `.env` (`DOTENV_EXISTS=False`) and no tracked `.db`/secret files. |
| Backend pytest suite (SQLite) | **VERIFIED** | `PYTEST_EXIT=0` — **61 passed, 0 failed, 3 warnings in 41.27s** (`$env:DATABASE_URL="sqlite:///$env:TEMP\twiggy_indep_verify.db"; python -m pytest backend/tests/ -v`). |
| Frontend TypeScript typecheck | **VERIFIED** | `TYPECHECK=0` (`npm run typecheck --prefix frontend` → `tsc --noEmit`, 0 errors). |
| Frontend Vitest suite | **VERIFIED** | `VITEST=0` — **3 test files, 12 passed (12) in 3.51s**. |
| Frontend production build | **VERIFIED** | `BUILD=0` (`vite build` in `4.06s`; `dist/index.html` 0.83 kB, `index.css` 34.88 kB, `index.js` 279.26 kB / gzip 80.54 kB). |
| Alembic migrations (`0001` → `0002` → `0001` → `0002`) | **VERIFIED** | `MIGRATE=0/0/0` on temp SQLite DB (`0002_constraints_and_indexes (head)`). |
| Dataset seeding & idempotency (`scripts/seed_db.py`) | **VERIFIED** | `SEED=0/0` — Run 1: `379.52 ms` (120 restaurants, 3,000 dishes inserted); Run 2: `122.45 ms` (0 inserted, 0 updated, 120/3,000 skipped). |
| Performance benchmarks (`scripts/benchmark_perf.py`) | **VERIFIED** | `BENCH_EXIT=0` (temp SQLite, `embedded_mcp`, `deterministic_fallback`). See §4. |
| Remote MCP Streamable HTTP (`test_mcp.py`) | **VERIFIED** | All 5 tests passed inside the reproduced pytest suite against real Uvicorn + `mcp 1.22.0` `ClientSession`, including `test_mcp_post_no_307_redirect` and `test_mcp_untrusted_description_prefix_bypass_and_breakout`. |
| Evaluation suite (`evaluation/scenarios.json` & `results.json`) | **VERIFIED** | Independently verified `TOTAL=36`, `UNIQUE_FIRST_TEXTS=36` in `evaluation/scenarios.json`; inspected `evaluation/results.json` summary (`40/40` intents, `36/36` scenarios, `9/9` security checks, `0` violations, `estimated_cost_usd: null`, `transport_used: "commerce_service_cart_edit, embedded_mcp"`). Note: `run_eval.py` was not re-executed over `evaluation/results.json` to preserve existing repo state. |
| External desktop MCP client (Claude Desktop / Cursor UI) | **NOT VERIFIED** | Not launched in this environment; verified via official Python SDK `streamable_http` `ClientSession`. |
| PostgreSQL 16 runtime verification | **NOT VERIFIED** | `pg_isready` returned `:5432 - accepting connections` (`PG_READY_RC=0`), but `DATABASE_URL` is unset and connecting with default `postgres:postgres` failed (`FATAL: password authentication failed for user "postgres"`). |
| Docker Desktop build & Compose startup | **NOT VERIFIED** | `docker info` exited `1` (`DOCKER_RC=1` — daemon not running locally). |
| Live LLM provider verification | **NOT VERIFIED** | `GOOGLE_API_KEY=False`, `OPENAI_API_KEY=False`, `ANTHROPIC_API_KEY=False`. All Genie/eval runs executed in `deterministic_fallback` mode. |

---

## 2. Repository Integrity Details

- **Modified files (56):** `.env.example`, `README.md`, `backend/alembic.ini`, `backend/app/{agent,api,commerce,core,mcp,models,schemas,services}/*`, `backend/app/main.py`, `backend/migrations/env.py`, `backend/requirements.txt`, `backend/tests/test_{agent,auth,db_seed,mcp}.py`, `docker-compose.yml`, `docs/{EVALUATION,MCP_TOOLS}.md`, `evaluation/{results.json,run_eval.py}`, `frontend/{Dockerfile,nginx.conf,vite.config.ts,src/**}`, `scripts/seed_db.py`.
- **Deleted files:** `0`.
- **Intentional untracked additions:** `.github/`, `backend/Dockerfile`, `backend/app/core/rate_limit.py`, `backend/entrypoint.sh`, `backend/migrations/versions/0002_constraints_and_indexes.py`, `backend/tests/{conftest.py,test_e2e_journeys.py,test_security_regression.py}`, `docker-compose.dev.yml`, `docs/{api,architecture,development,testing,limitations.md}`, `evaluation/scenarios.json`, `frontend/src/test/redaction.test.ts`, `scripts/benchmark_perf.py`.
- **Secrets check:** `.env` does not exist in working tree; no tracked `.db`/`.sqlite*` files detected.
- **Line-ending note:** Git printed standard LF→CRLF warnings on Windows working copies; no content corruption.

---

## 3. Reproduced Test & Build Evidence

1. **Backend pytest suite**
   - Command: `$env:DATABASE_URL="sqlite:///$env:TEMP\twiggy_indep_verify.db"; python -m pytest backend/tests/ -v`
   - Result: `PYTEST_EXIT=0` — **61 passed, 0 failed, 3 warnings in 41.27s** (vs agent-reported `33.39s`).
   - Breakdown: `test_agent.py` (11), `test_auth.py` (5), `test_commerce.py` (6), `test_db_seed.py` (2), `test_e2e_journeys.py` (20), `test_mcp.py` (5), `test_security_regression.py` (12).
   - Warnings (upstream only): 1× `StarletteDeprecationWarning` (`httpx` w/ `testclient`), 2× `websockets.legacy` deprecation warnings from `uvicorn`.
2. **Frontend checks**
   - `npm run typecheck --prefix frontend`: exit `0`, 0 errors.
   - `npm test --prefix frontend`: exit `0`, **3 files / 12 tests passed in 3.51s** (`format.test.ts` 5, `sse.test.ts` 6, `redaction.test.ts` 1).
   - `npm run build --prefix frontend`: exit `0`, built in `4.06s` (`dist/index.html` 0.83 kB / gzip 0.49 kB; `dist/assets/index-Bq-Ge6Wz.css` 34.88 kB / gzip 6.92 kB; `dist/assets/index-mEbjmQpQ.js` 279.26 kB / gzip 80.54 kB).
3. **Alembic & seed idempotency**
   - Command: `alembic upgrade head && alembic downgrade -1 && alembic upgrade head && alembic current` on `$env:TEMP\twiggy_alembic_verify.db`.
   - Result: `MIGRATE=0/0/0`, head `0002_constraints_and_indexes`.
   - Seed Run 1: `379.52 ms` (120 restaurants, 3,000 dishes inserted).
   - Seed Run 2: `122.45 ms` (0 inserted, 0 updated, 120 restaurants skipped, 3,000 dishes skipped).

---

## 4. Independently Reproduced Performance Benchmarks

Source: `python scripts/benchmark_perf.py` (`BENCH_EXIT=0`, Windows 10 AMD64, 12 CPUs, Python 3.11.0, 120 restaurants / 3,000 dishes, isolated temp SQLite, `embedded_mcp`, `deterministic_fallback`):

| Layer | Operation | N | Min (ms) | Median (ms) | Mean (ms) | P95 (ms) | Max (ms) |
|---|---|---:|---:|---:|---:|---:|---:|
| DB | `search_restaurants_city_open` | 15 | 0.68 | 0.94 | 1.09 | 2.63 | 2.63 |
| DB | `get_menu_veg_only` | 15 | 0.71 | 1.02 | 1.17 | 2.23 | 2.23 |
| REST | `GET /api/health` | 15 | 2.08 | 2.55 | 2.90 | 4.15 | 4.15 |
| REST | `GET /api/restaurants` | 15 | 7.28 | 8.79 | 8.98 | 11.12 | 11.12 |
| REST | `GET /api/restaurants/R001/menu` | 15 | 7.20 | 8.78 | 9.20 | 12.98 | 12.98 |
| REST | `GET /api/cart` | 15 | 6.10 | 7.58 | 7.88 | 12.08 | 12.08 |
| MCP | `search_restaurants` | 15 | 5.11 | 9.04 | 8.52 | 13.53 | 13.53 |
| MCP | `get_menu` | 15 | 2.80 | 4.63 | 5.08 | 9.14 | 9.14 |
| Genie | `turn_latency` (post-warmup) | 8 | 24.91 | 92.02 | 83.11 | 126.18 | 126.18 |

---

## 5. Independent Security Review — Additional Subtle Findings

While the core remediation fixes (fail-fast `SECRET_KEY`, 72B bcrypt guard, `CommerceError` import, guarded `expires_at > now` and `cancel_order` `UPDATE`, MCP `str(dict)` fix, `/mcp` no-307 redirect, same-turn LLM confirmation block, `untrusted_description` escaping) passed regression tests, independent code inspection of `backend/app/core/rate_limit.py` identified two **remaining bypass/hardening issues**:

1. **[MEDIUM] `X-Forwarded-For` spoofing bypass (`backend/app/core/rate_limit.py:95-101`)**
   - `get_client_ip()` unconditionally trusts the *first* IP in `X-Forwarded-For`. Direct callers (or callers behind a proxy that appends rather than overwrites `X-Forwarded-For`) can rotate arbitrary header values to bypass per-IP limits on `/api/auth/*`, `/api/eval/token`, and `/mcp`.
   - **Remediation:** Trust `X-Forwarded-For` only when `request.client.host` is in an explicit `TRUSTED_PROXY_IPS` allowlist (or use the rightmost untrusted hop).
2. **[MEDIUM] Unvalidated Bearer token suffix keying & single-process state (`backend/app/core/rate_limit.py:114-120, 171-177`)**
   - `/api/chat` keys its bucket on `tok:{token_part[-16:]}` before JWT verification, allowing invalid-token spam to rotate random suffixes and bypass chat throttling (filling up to `max_keys` entries before pruning).
   - **Remediation:** Key unauthenticated/invalid requests by client IP; key authenticated requests only by verified `sub` user ID. Use Redis/shared store before multi-worker horizontal scaling.
3. **[LOW] `rate_limit.py` note on `backend/tests/test_e2e_journeys.py`**
   - `e2e_env` disables `RATE_LIMIT_ENABLED` for the E2E journeys fixture to avoid hitting 20/min/IP across 20 sequential signups; rate limiting itself remains independently tested in `test_security_regression.py::test_rate_limiting_returns_429`.

---

## 6. Evaluation Review

- **`evaluation/scenarios.json`:** Independently verified **`TOTAL=36`** scenarios with **`UNIQUE_FIRST_TEXTS=36`** (all 36 opening prompts are distinct, resolving the previous 13-unique-prompt duplication in `intents.json`).
- **`evaluation/results.json` (inspected, not overwritten):**
  - Timestamp: `2026-12-25T07:48:44.480217+00:00`
  - Mode / Provider / Model: `deterministic_fallback` / `rule_based` / `null` (honestly NOT labeled as live LLM).
  - Transport: `commerce_service_cart_edit, embedded_mcp` (no longer `commerce_service_fallback`).
  - Counts: `40/40` intents, `36/36` scenarios, `9/9` security checks; `0` allergen, null-allergen, dietary, budget, confirmation-bypass, or unauthorized-attempt violations.
  - Latency metrics: `min=21.6 ms`, `median=99.4 ms`, `mean=105.1 ms`, `p95=212.4 ms`, `max=518.9 ms` (coherent distribution after adding warmup turn).
  - Cost: `estimated_cost_usd: null` (no fake `0.0`).

---

## 7. Remaining Actions & Final Classification

**Classification: `READY AFTER FIXES`** *(SQLite passing alone does not change the classification)*

Remaining actions required before `PRODUCTION-READY`:
1. **Run PostgreSQL 16 runtime verification** (migrations, seeding, concurrent cart/checkout/cancel locking, and `pytest` against a live Postgres DB with valid credentials — also covered by `.github/workflows/ci.yml`).
2. **Start Docker Desktop and verify** `docker compose build`, `docker compose up`, container healthchecks (`/api/ready`), frontend→backend proxy, and `/mcp` order flow.
3. **Run live LLM verification** with a real `GOOGLE_API_KEY` or `OPENAI_API_KEY` (and install `langchain-anthropic` if Anthropic support is desired).
4. **Harden `backend/app/core/rate_limit.py`**: restrict `X-Forwarded-For` trust to known proxies, key `chat` buckets by verified `sub` (or IP on invalid tokens), and back rate limiting with Redis when scaling past one worker.
5. **Test one real external desktop MCP client** (Claude Desktop or Cursor) against the running `/mcp/` endpoint.
