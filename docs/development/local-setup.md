# Local Development Setup

## Prerequisites

- **Python** 3.11+
- **Node.js** 20+ and npm
- **Docker** & Docker Compose v2 (optional, for containerized PostgreSQL or full stack)

---

## Option A: Native Local Setup (Fastest for Iteration)

### 1. Configure Environment

```bash
cp .env.example .env
```

For quick local dev without PostgreSQL, set:

```env
DATABASE_URL=sqlite:///./twiggy_genie.db
```

For local PostgreSQL, ensure the database exists (`CREATE DATABASE twiggy_genie;`). If your PostgreSQL password contains reserved URL characters such as `@`, `:`, or `/`, URL-encode them inside `DATABASE_URL` (for example `@` → `%40`).

### 2. Install Backend Dependencies & Migrate DB

```bash
pip install -r backend/requirements.txt

cd backend
alembic upgrade head
cd ..
```

### 3. Seed the Dataset (Idempotent)

```bash
# Uses DATABASE_URL from .env (PostgreSQL by default)
python scripts/seed_db.py

# Or explicitly seed local SQLite:
python scripts/seed_db.py --sqlite
```

This imports the exact 120 restaurants (`R001`–`R120`) and 3,000 dishes (`D0001`–`D3000`) from `twiggy_genie_dataset/`.

### 4. Start Backend (FastAPI + `/mcp`)

```bash
cd backend
uvicorn app.main:app --reload --port 8000
```

- API docs: `http://127.0.0.1:8000/docs`
- Health check: `http://127.0.0.1:8000/api/health`
- Remote MCP endpoint: `http://127.0.0.1:8000/mcp`

### 5. Start Frontend (Vite + React)

In a separate terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` and `/mcp` to `http://127.0.0.1:8000`.

---

## Option B: Docker Compose (Development, Hot Reload)

Uses [`docker-compose.dev.yml`](../../docker-compose.dev.yml) with bind mounts, `uvicorn --reload`, and `vite dev`:

```bash
docker compose -f docker-compose.dev.yml up --build
```

---

## Option C: Docker Compose (Production-Minded)

Uses [`docker-compose.yml`](../../docker-compose.yml), multi-stage Dockerfiles (`backend/Dockerfile` + `frontend/Dockerfile`), non-root backend user, no bind mounts, and required `SECRET_KEY` / `POSTGRES_PASSWORD`:

```bash
cp .env.example .env
# Edit .env and set strong values for POSTGRES_PASSWORD and SECRET_KEY
# Generate a secret with:
#   python -c "import secrets; print(secrets.token_urlsafe(48))"

# Optional: set SEED_ON_STARTUP=true for the very first boot
docker compose up --build -d
```

- Frontend (Nginx): `http://localhost:5173`
- Backend API / MCP: `http://localhost:8000`
- PostgreSQL: bound to `127.0.0.1:5432` (loopback only)

---

## Optional LLM Providers

Genie works out-of-the-box with no API keys in `deterministic_fallback` mode over the exact same 8 MCP tools. To enable LLM tool calling, install the desired optional package from [`backend/requirements.txt`](../../backend/requirements.txt) and set the corresponding key in `.env`:

- **Gemini**: `pip install langchain-google-genai` + `GOOGLE_API_KEY`
- **OpenAI**: `pip install langchain-openai` + `OPENAI_API_KEY`
- **Anthropic**: `pip install langchain-anthropic` + `ANTHROPIC_API_KEY`
