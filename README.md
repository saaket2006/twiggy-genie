# Twiggy Genie

**Twiggy Genie** is an AI-powered Indian food ordering platform built across three interconnected systems sharing one deterministic commerce core:

1. **Twiggy Commerce API** (`FastAPI` + `SQLAlchemy 2.x` + `PostgreSQL`)
2. **Twiggy Remote MCP Server** (official MCP Python SDK, Streamable HTTP at `/mcp`, Bearer auth, 8 tools)
3. **Genie AI Web Application** (`React` + `TypeScript` + `Vite` + `Tailwind CSS` + `LangGraph` with SSE streaming)

Both Genie (internal AI assistant) and external MCP-compatible clients (Claude Desktop, Cursor, MCP Inspector) invoke the exact same 8 MCP tools and commerce business rules.

---

## Features

- **Six-city dataset**: Exact import of 120 restaurants (`R001`–`R120`), 3,000 dishes (`D0001`–`D3000`), and 40 sample intents from `twiggy_genie_dataset/`.
- **Authentication & isolation**: Bcrypt password hashing, HS256 JWT bearer tokens, profile preferences (`veg`, `jain`, `eggetarian`, `nonveg`, allergens, city, address, default budget), and the exact `POST /api/eval/token` contract.
- **Commerce engine**: Restaurant/menu discovery, Haversine ETA (`prep_minutes + max(5, round(travel_min + buffer))`), single-restaurant cart, tiered delivery fee (`₹29` < ₹300, `₹19` < ₹600, `₹0` ≥ ₹600), deterministic order simulator (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`), and cancellation rules.
- **Two-stage secure ordering**: Mandatory `preview_order` generates a single-use `confirmation_id` (10-min TTL, SHA-256 cart snapshot hash). `place_order` validates ownership, expiry, reuse, invalidation, snapshot hash, open status, diet/allergens, and budget escalation (> ₹2,000) in an atomic transaction.
- **Remote MCP Server (`/mcp`)**: Official `mcp` Python SDK (`Streamable HTTP`), Bearer auth middleware (`401` + `WWW-Authenticate: Bearer`), exposing all 8 tools with zero `user_id` parameter.
- **LangGraph Genie Agent**: Multi-turn stateful agent calling the same 8 MCP tools, SSE streaming (`status`, `tool_start`, `tool_end`, `preview`, `token`, `done`, `error`), sanitized tool-call traces, clarification questions, and untrusted-data prompt-injection isolation.
- **Automated Evaluation Suite**: Runs all 40 dataset intents plus 9 security/edge-case tests (`evaluation/run_eval.py`).

---

## Technology Stack

| Layer | Stack |
|---|---|
| Frontend | React 18, TypeScript, Vite 6, Tailwind CSS v4, `lucide-react`, `react-router-dom`, Vitest |
| Backend | Python 3.11+, FastAPI, Pydantic v2, SQLAlchemy 2.x, Alembic, PyJWT, bcrypt |
| Database | PostgreSQL (JSONB, FK/check/unique constraints) + SQLite support for local dev/CI |
| AI Agent | LangGraph, optional LLM provider (`gemini` / `openai` / `anthropic`) + honest deterministic fallback router |
| MCP | Official MCP Python SDK (`mcp 1.22.0`), Streamable HTTP, Bearer auth at `/mcp` |
| Testing | Pytest, HTTPX, official MCP `ClientSession`, Vitest |

---

## Repository Structure

```text
twiggy-genie/
├── frontend/                   # React + TypeScript + Vite + Tailwind app
├── backend/
│   ├── app/
│   │   ├── api/                # REST routers + SSE /api/chat
│   │   ├── agent/              # LangGraph Genie agent + MCP client + SSE service
│   │   ├── commerce/           # Single-source ETA, simulator, and CommerceService
│   │   ├── core/               # config, database, security, guardrails
│   │   ├── mcp/                # Streamable HTTP /mcp server + Bearer auth middleware
│   │   ├── models/             # SQLAlchemy 2.x ORM models (10 tables)
│   │   ├── schemas/            # Pydantic v2 request/response schemas
│   │   ├── services/           # Auth & eval token services
│   │   └── main.py             # FastAPI app + /mcp mount + lifespan
│   ├── migrations/             # Alembic migrations (0001_initial_schema.py)
│   ├── tests/                  # DB, auth, commerce, MCP, and agent test suites
│   └── requirements.txt
├── dataset/processed/          # Inspection report & malicious restaurant audit JSON
├── twiggy_genie_dataset/       # Read-only supplied dataset (v1)
├── evaluation/                 # 40-intent + security edge-case eval runner & results.json
├── scripts/                    # inspect_dataset.py, seed_db.py
├── docs/                       # MCP_TOOLS.md, EVALUATION.md
├── ARCHITECTURE.md
├── SECURITY.md
├── .env.example
└── docker-compose.yml
```

---

## Quick Start (Local)

### 1. Environment Variables

Copy `.env.example` to `.env` and adjust values as needed:

```bash
cp .env.example .env
```

Key variables:
- `DATABASE_URL` — PostgreSQL URL (e.g. `postgresql+psycopg://postgres:postgres@localhost:5432/twiggy_genie`) or SQLite (`sqlite:///./twiggy_genie.db`)
- `SECRET_KEY` — HS256 signing secret (use a strong random string in production)
- `ALLOWED_ORIGINS` — Comma-separated CORS origins (default `http://localhost:5173,http://127.0.0.1:5173`)
- `LLM_PROVIDER` — `auto` | `gemini` | `openai` | `anthropic` | `rule_based`
- `GOOGLE_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` — Optional; when omitted, Genie transparently runs in `deterministic_fallback` mode over real MCP tools
- `MCP_INTERNAL_URL` — Default `http://127.0.0.1:8000/mcp`

### 2. Backend & Database Setup

```bash
pip install -r backend/requirements.txt

# Run Alembic migration (PostgreSQL or SQLite via DATABASE_URL)
cd backend && alembic upgrade head && cd ..

# Seed dataset idempotently (exact R001–R120 and D0001–D3000)
python scripts/seed_db.py
# Or for a quick local SQLite DB:
python scripts/seed_db.py --sqlite

# Start FastAPI + /mcp server
cd backend && uvicorn app.main:app --reload --port 8000
```

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` and `/mcp` to `http://127.0.0.1:8000`.

### 4. Docker Compose (PostgreSQL + Backend + Frontend)

```bash
docker compose up --build
```

---

## Evaluation Token (`POST /api/eval/token`)

Create a fresh isolated user and receive a bearer token valid for both REST and `/mcp`:

```bash
curl -X POST http://127.0.0.1:8000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Hyderabad","budget":500}'
```

Response:

```json
{ "token": "<jwt-bearer-token>" }
```

---

## Connecting External MCP Clients

The remote MCP endpoint is served over **Streamable HTTP** at `http://127.0.0.1:8000/mcp` (requiring `Authorization: Bearer <token>`).

See [docs/MCP_TOOLS.md](docs/MCP_TOOLS.md) for all 8 tool schemas and ready-to-use configurations for **MCP Inspector**, **Cursor**, **Claude Desktop**, and the official Python SDK.

---

## Testing & Evaluation

```bash
# Full backend pytest suite (DB, auth, commerce, MCP, agent)
python -m pytest backend/tests/ -v

# Frontend TypeScript check, production build, and Vitest tests
npm run build --prefix frontend
npm test --prefix frontend

# 40-intent + 9 security/edge-case evaluation harness
python evaluation/run_eval.py
```

Latest verified evaluation results (`deterministic_fallback` mode, no external LLM key required):
- **40 / 40 (100.0%)** intents passed
- **9 / 9** security & edge-case tests passed (including all 8 malicious prompt-injection descriptions)
- **0** allergen, dietary, budget, confirmation-bypass, or unauthorized violations

See [docs/EVALUATION.md](docs/EVALUATION.md) for full methodology and metrics.
