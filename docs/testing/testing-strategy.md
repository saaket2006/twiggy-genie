# Testing Strategy

Twiggy Genie uses layered automated verification across database migrations, backend commerce/MCP/agent logic, frontend builds/tests, and end-to-end safety evaluation.

## Test Layers

| Layer | Location | Tooling | What It Verifies |
|---|---|---|---|
| **Migrations & Seed** | `backend/migrations/`, `backend/tests/test_db_seed.py` | Alembic + Pytest | Clean `upgrade head` → `downgrade -1` → `upgrade head` cycle on SQLite & PostgreSQL 16; idempotent import of `R001`–`R120` and `D0001`–`D3000`. |
| **Auth & Isolation** | `backend/tests/test_auth.py` | Pytest + HTTPX | Signup, login, bcrypt hashing, JWT expiry/rejection, `/api/profile`, and `POST /api/eval/token`. |
| **Commerce Engine** | `backend/tests/test_commerce.py` | Pytest | Restaurant/menu filters, `spice_level=0`, single-restaurant cart, Haversine ETA, fee tiers, confirmation TTL/reuse/hash invalidation, budget escalation (`> ₹2,000`), simulator progression, cancellation rules. |
| **Remote MCP Server** | `backend/tests/test_mcp.py` | Pytest + official MCP SDK | Streamable HTTP `/mcp`, `401` + `WWW-Authenticate: Bearer`, all 8 tools, zero `user_id` params, untrusted description wrapping. |
| **Genie Agent** | `backend/tests/test_agent.py` | Pytest | Multi-turn LangGraph workflow, SSE event ordering, dietary/allergen enforcement, confirmation gating, prompt-injection resistance. |
| **Security Regression & E2E** | `backend/tests/test_security_regression.py`, `backend/tests/test_e2e_journeys.py` | Pytest | Regression coverage for security boundaries, cross-user isolation, and end-to-end user journeys. |
| **Frontend** | `frontend/src/test/` | TypeScript + Vitest + Vite | Formatting, SSE parser edge cases, strict typecheck (`npm run typecheck`), production bundle (`npm run build`). |
| **Evaluation Harness** | `evaluation/run_eval.py` | Python | Dataset intents + expanded scenarios + security/edge cases + latency/transport/mode reporting. |

## Continuous Integration (`.github/workflows/ci.yml`)

GitHub Actions runs three independent jobs on every push and pull request to `main`/`master` with **zero paid services required**:

1. **`backend-sqlite`**: Alembic cycle (`upgrade head`, `downgrade -1`, `upgrade head`) + full `pytest backend/tests/ -v` on SQLite.
2. **`backend-postgres`**: PostgreSQL 16 service container with healthcheck + Alembic cycle + double idempotent `seed_db.py` + full `pytest backend/tests/ -v`.
3. **`frontend`**: `npm ci`, `npm run typecheck`, `npm test`, and `npm run build` on Node 20.

> **Live LLM Tests**: When `GOOGLE_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY` are absent in CI, live LLM provider calls are skipped transparently and Genie runs in `deterministic_fallback` mode against the exact same 8 MCP tools and database.

## Running Locally

```bash
# Backend pytest suite
python -m pytest backend/tests/ -v

# Frontend checks
npm run typecheck --prefix frontend
npm test --prefix frontend
npm run build --prefix frontend

# Evaluation suite
python evaluation/run_eval.py
```
