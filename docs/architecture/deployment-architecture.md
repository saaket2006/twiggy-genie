# Deployment Architecture

Production-minded Docker Compose topology defined in [`docker-compose.yml`](../../docker-compose.yml) and [`backend/Dockerfile`](../../backend/Dockerfile).

```mermaid
flowchart TB
    subgraph Host["Docker Host"]
        subgraph PublicPorts["Exposed Ports"]
            P5173["5173 -> frontend:80"]
            P8000["8000 -> backend:8000"]
            P5432["127.0.0.1:5432 -> postgres:5432\n(loopback only)"]
        end

        subgraph Stack["Docker Compose Services"]
            FE["frontend\n(nginx:1.27-alpine)\nMulti-stage Vite build\nNo bind mounts"]
            BE["backend\n(python:3.11-slim, non-root twiggy)\nentrypoint.sh -> alembic upgrade head\n-> optional seed -> uvicorn :8000\nHEALTHCHECK /api/ready"]
            PG["postgres\n(postgres:16-alpine)\npg_isready healthcheck\nVolume: pgdata"]
        end
    end

    Client(["User Browser / MCP Client"]) --> P5173
    ExtMCP(["Direct API / MCP Client"]) --> P8000
    LocalAdmin(["Local DB Tooling"]) -.-> P5432

    P5173 --> FE
    P8000 --> BE
    P5432 --> PG

    FE -->|"/api/ (SSE proxy_buffering off)\n/mcp"| BE
    BE -->|"DATABASE_URL\n(depends_on: service_healthy)"| PG
    FE -.->|"depends_on: backend healthy"| BE
```

## Production vs. Development Compose

| Aspect | `docker-compose.yml` (Prod-minded) | `docker-compose.dev.yml` (Dev) |
|---|---|---|
| Backend Image | Multi-stage `backend/Dockerfile` (`twiggy` non-root user) | `python:3.11-slim` with `pip install` & `--reload` |
| Frontend Image | Multi-stage `frontend/Dockerfile` (`nginx:1.27-alpine`) | `node:20-alpine` running `vite dev` |
| Bind Mounts | None (immutable containers) | Repo mounted for live reload |
| `SECRET_KEY` | Required (`${SECRET_KEY:?Set SECRET_KEY in .env}`) | Dev default fallback allowed |
| Postgres Port | `127.0.0.1:5432:5432` (loopback only) | `127.0.0.1:5432:5432` |
| `EVAL_TOKEN_ENABLED` | `false` by default | `true` by default |
| `RATE_LIMIT_ENABLED` | `true` by default | `false` by default |
| `SEED_ON_STARTUP` | `false` by default (opt-in via env) | Always runs `seed_db.py` on start |
