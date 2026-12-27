# Twiggy Genie

**Twiggy Genie** is an AI-powered Indian food ordering platform built across three interconnected systems sharing one deterministic commerce core:

1. **Twiggy Commerce API** (`FastAPI` + `SQLAlchemy 2.x` + `PostgreSQL 16`)
2. **Twiggy Remote MCP Server** (official MCP Python SDK `mcp==1.22.0`, Streamable HTTP at `/mcp`, Bearer auth, 8 tools)
3. **Genie AI Web Application** (`React` + `TypeScript` + `Vite` + `Tailwind CSS` + `LangGraph` with SSE streaming)

Both Genie (internal AI assistant) and external MCP-compatible clients (Claude Desktop, Cursor, MCP Inspector) invoke the exact same 8 MCP tools and commerce business rules.

---

## Features

- **Six-city dataset**: Exact import of 120 restaurants (`R001`–`R120`), 3,000 dishes (`D0001`–`D3000`), and 40 sample intents from `twiggy_genie_dataset/`.
- **Authentication & isolation**: Bcrypt password hashing, HS256 JWT bearer tokens, profile preferences (`veg`, `jain`, `eggetarian`, `nonveg`, allergens, city, address, default budget), and `POST /api/eval/token`.
- **Commerce engine**: Restaurant/menu discovery, Haversine ETA (`prep_minutes + max(5, round(travel_min + buffer))`), single-restaurant cart, tiered delivery fee (`₹29` < ₹300, `₹19` < ₹600, `₹0` ≥ ₹600), deterministic order simulator (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`), and cancellation rules.
- **Two-stage secure ordering**: Mandatory `preview_order` generates a single-use `confirmation_id` (10-min TTL, SHA-256 cart snapshot hash). `place_order` validates ownership, expiry, reuse, invalidation, snapshot hash, open status, diet/allergens (`NULL` fails closed), and budget escalation (> ₹2,000) in an atomic transaction.
- **Remote MCP Server (`/mcp`)**: Official `mcp==1.22.0` Python SDK (`FastMCP`, stateless Streamable HTTP), Bearer auth middleware (`401` + `WWW-Authenticate: Bearer`), exposing all 8 tools with zero `user_id` parameter.
- **LangGraph Genie Agent**: Multi-turn stateful agent calling the same 8 MCP tools, powered by live **Gemini (`gemini-3.5-flash-lite`)** via `langchain-google-genai` (or transparent `deterministic_fallback` when no API key is configured), with SSE streaming (`status`, `tool_start`, `tool_end`, `preview`, `token`, `done`, `error`), sanitized tool-call traces, clarification questions, and untrusted-data prompt-injection isolation.
- **CI, Containerization & Cloud Blueprints**: Multi-stage `backend/Dockerfile` + `frontend/Dockerfile` (verified builds), production-minded `docker-compose.yml`, hot-reload `docker-compose.dev.yml`, [render.yaml](render.yaml), [frontend/vercel.json](frontend/vercel.json), [.env.production.example](.env.production.example), and GitHub Actions CI covering SQLite, PostgreSQL 16, Alembic migrations, and frontend checks.

---

## Quick Start

### Option 1: Docker Compose (Production-Minded)

```bash
cp .env.example .env
# Set strong values for POSTGRES_PASSWORD and SECRET_KEY in .env
docker compose up --build -d
```

- Web App (Nginx): `http://localhost:5173`
- API & `/mcp`: `http://localhost:8000`
- PostgreSQL: `127.0.0.1:5432` (loopback only)

### Option 2: Docker Compose (Development, Hot Reload)

```bash
docker compose -f docker-compose.dev.yml up --build
```

### Option 3: Local Native Setup

```bash
cp .env.example .env
pip install -r backend/requirements.txt

cd backend && alembic upgrade head && cd ..
python scripts/seed_db.py --sqlite   # or omit --sqlite for PostgreSQL

# Terminal 1: Backend + /mcp
cd backend && uvicorn app.main:app --reload --port 8000

# Terminal 2: Frontend
cd frontend && npm install && npm run dev
```

### Option 4: Cloud Production Deployment (Render / Vercel / Neon)

- Use [.env.production.example](.env.production.example) as the variable template (configure in hosting dashboards; never commit `.env` or `.env.production`).
- For Neon or managed PostgreSQL, use the SQLAlchemy v3 driver prefix **`postgresql+psycopg://`** with `?sslmode=require` (and URL-encode special characters in passwords, e.g., `@` → `%40`).
- Keep `SEED_ON_STARTUP=false` in production and run the idempotent seed explicitly once after migrations:

```bash
python /app/scripts/seed_db.py
```

- Blueprints included: [render.yaml](render.yaml) (FastAPI + `/mcp` Docker service) and [frontend/vercel.json](frontend/vercel.json) (React SPA routing).

See [docs/development/local-setup.md](docs/development/local-setup.md) and [docs/development/environment-variables.md](docs/development/environment-variables.md) for details.

---

## Documentation

### Architecture Diagrams (Mermaid)
- [System Architecture](docs/architecture/system-architecture.md)
- [Component Architecture](docs/architecture/component-architecture.md)
- [Database ER Diagram (10 Tables)](docs/architecture/database-er.md)
- [Authentication Flow](docs/architecture/authentication-flow.md)
- [MCP Architecture](docs/architecture/mcp-architecture.md)
- [Genie LangGraph Workflow](docs/architecture/genie-workflow.md)
- [Order Lifecycle State Machine](docs/architecture/order-lifecycle.md)
- [Order Confirmation Sequence](docs/architecture/order-confirmation-sequence.md)
- [Deployment Architecture](docs/architecture/deployment-architecture.md)
- [Data Flow & Security Boundaries](docs/architecture/security-boundaries.md)

### API, MCP, Testing & Limitations
- [REST API Reference](docs/api/rest-api-reference.md)
- [MCP Tools Reference](docs/api/mcp-tools-reference.md) · [External Client Setup](docs/MCP_TOOLS.md)
- [Testing Strategy & CI](docs/testing/testing-strategy.md)
- [Evaluation Report](docs/EVALUATION.md)
- [Known Limitations](docs/limitations.md)
- [Security Overview](SECURITY.md)

---

## Testing & Evaluation

```bash
python -m pytest backend/tests/ -v
npm run typecheck --prefix frontend
npm test --prefix frontend
npm run build --prefix frontend
python evaluation/run_eval.py
```

Verified locally: **61/61** backend tests (auth, commerce, DB/seed, MCP Streamable HTTP, agent, security regressions, 20 E2E journeys), **12/12** frontend Vitest tests, clean Vite production build, **40/40** intents + **36/36** distinct eval scenarios (`0` violations), Docker Compose production image builds, PostgreSQL migrations & idempotent seeding, and live multi-turn Gemini (`gemini-3.5-flash-lite`) tool calling.

See [docs/testing/post-remediation-verification.md](docs/testing/post-remediation-verification.md) for full independent verification details. When no LLM API key is configured, Genie runs transparently in `deterministic_fallback` mode over the exact same 8 MCP tools and database.
