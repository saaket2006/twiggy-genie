# Environment Variables

Reference for all environment variables defined in [`.env.example`](../../.env.example), [`backend/app/core/config.py`](../../backend/app/core/config.py), and [`docker-compose.yml`](../../docker-compose.yml).

## Application & Database

| Variable | Default | Description |
|---|---|---|
| `APP_ENV` | `development` | Runtime environment (`development`, `test`, or `production`). |
| `POSTGRES_USER` | `postgres` | PostgreSQL user (used by Docker Compose). |
| `POSTGRES_PASSWORD` | *(required in prod Compose)* | PostgreSQL password. |
| `POSTGRES_DB` | `twiggy_genie` | PostgreSQL database name. |
| `DATABASE_URL` | `postgresql+psycopg://postgres:postgres@localhost:5432/twiggy_genie` | SQLAlchemy database URL. SQLite (`sqlite:///./twiggy_genie.db`) is supported for local dev and tests. |
| `SEED_ON_STARTUP` | `false` | When `true`, `backend/entrypoint.sh` runs `python /app/scripts/seed_db.py` after `alembic upgrade head`. |

## Security & Authentication

| Variable | Default | Description |
|---|---|---|
| `SECRET_KEY` | dev fallback *(required in prod Compose)* | HS256 JWT signing secret. Always set a strong random value in production. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `1440` | JWT lifetime in minutes (default: 24 hours). |
| `ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated CORS allowlist. |
| `RATE_LIMIT_ENABLED` | `true` (`.env.example` / prod Compose) | Enables rate limiting protections. |
| `EVAL_TOKEN_ENABLED` | `true` (dev) / `false` (prod Compose) | Gates `POST /api/eval/token` isolated eval user provisioning. |

## Commerce & Guardrails

| Variable | Default | Description |
|---|---|---|
| `CONFIRMATION_TTL_MINUTES` | `10` | Expiry window for `order_confirmations` IDs created by `preview_order`. |
| `BUDGET_ESCALATION_THRESHOLD` | `2000` | Orders with total `> ₹2,000` require `budget_override_confirmed=true`. |
| `TRAVEL_SPEED_KMH` | `17.0` | Average delivery speed used in Haversine ETA calculation. |
| `PICKUP_BUFFER_MINUTES` | `4` | Fixed pickup buffer added to travel time in ETA calculation. |
| `ORDER_SIMULATOR_STEP_SECONDS` | `15` | Seconds per lifecycle status transition (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`). |

## Remote MCP Server

| Variable | Default | Description |
|---|---|---|
| `MCP_INTERNAL_URL` | `http://127.0.0.1:8000/mcp` | Internal Streamable HTTP MCP endpoint used by Genie's `TwiggyMCPClient`. |
| `MCP_ENABLE_DNS_REBINDING_PROTECTION` | `false` (dev) / `true` (prod Compose) | Enables MCP transport DNS rebinding protection. |
| `MCP_ALLOWED_HOSTS` | `localhost,127.0.0.1` (dev) / `localhost,127.0.0.1,backend` (prod Compose) | Allowed `Host` headers when DNS rebinding protection is enabled. |

## LLM Configuration (Optional)

| Variable | Default | Description |
|---|---|---|
| `LLM_PROVIDER` | `auto` | `auto` \| `gemini` \| `openai` \| `anthropic` \| `mock` \| `rule_based`. |
| `LLM_MODEL` | `""` | Optional model name override for the active provider. |
| `GOOGLE_API_KEY` | `""` | Enables Gemini tool calling (requires `langchain-google-genai`). |
| `OPENAI_API_KEY` | `""` | Enables OpenAI tool calling (requires `langchain-openai`). |
| `ANTHROPIC_API_KEY` | `""` | Enables Anthropic tool calling (requires `langchain-anthropic`). |
