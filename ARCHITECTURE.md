# Twiggy Genie — Architecture

## 1. High-Level Component Architecture

Twiggy Genie separates presentation, AI orchestration, MCP protocol transport, deterministic commerce logic, and relational persistence so that **no business rule or security guardrail is duplicated**.

```mermaid
flowchart LR
    UI["React + TS Web App\n(frontend/)"] -->|REST + SSE /api/chat| API["FastAPI Backend\n(app/api/)"]
    EXT["External MCP Clients\n(Claude Desktop, Cursor, Inspector)"] -->|Streamable HTTP + Bearer| MCP["Remote MCP Server\n(/mcp, app/mcp/)"]
    API -->|/api/chat| AGENT["LangGraph Genie Agent\n(app/agent/)"]
    AGENT -->|Same 8 MCP Tools\nBearer-scoped| MCP
    API --> COMMERCE["CommerceService\n(app/commerce/service.py)"]
    MCP --> COMMERCE
    COMMERCE --> GUARD["Deterministic Guardrails\n(app/core/guardrails.py)"]
    COMMERCE --> DB[("PostgreSQL / SQLite\nSQLAlchemy 2.x + Alembic")]
```

---

## 2. Shared Commerce Core (Single Source of Truth)

`backend/app/commerce/service.py` implements every domain operation accepting `(db: Session, user: User, ...)`:

- `search_restaurants` — city, cuisine, name query, rating, price band, open status, max ETA.
- `get_menu` — restaurant menu with veg/jain/spice/price/allergen filtering.
- `add_to_cart`, `update_cart_item`, `remove_from_cart`, `clear_cart`, `view_cart` — single-restaurant enforcement, quantity validation (`1..50`), diet/allergen checks, delivery fee tiers (`₹29` / `₹19` / `₹0`), automatic invalidation of prior unconsumed `OrderConfirmation` records.
- `preview_order` — validates cart, restaurant open status, and user restrictions; computes SHA-256 `cart_snapshot_hash`; persists single-use `OrderConfirmation` (`conf_<hex>`, 10-min TTL, `requires_budget_escalation = total > 2000`).
- `place_order` — atomic transaction verifying ownership, expiry, reuse, invalidation, snapshot hash match, open status, restrictions, and explicit `budget_override_confirmed=True` when `total > 2000`; snapshots `OrderItem.unit_price` and `dish_name` so historical orders are immutable against future menu edits.
- `list_orders`, `get_order`, `track_order`, `cancel_order` — deterministic lifecycle progression (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) computed from elapsed time since `created_at`; cancellation allowed in `PLACED`, `ACCEPTED`, `PREPARING`.

---

## 3. Data Model (10 Relational Tables)

Defined in `backend/app/models/` and migrated via `backend/migrations/versions/0001_initial_schema.py`:

- `users` — auth credentials, city, delivery address, coordinates, `diet`, `allergens` (JSON/JSONB), `default_budget`.
- `restaurants` — exact dataset IDs `R001`–`R120`, coordinates, rating, `is_open`, `price_band`, raw `description`.
- `dishes` — exact dataset IDs `D0001`–`D3000`, FK to `restaurants`, `veg_type`, `jain_friendly`, exact `spice_level` (preserving `0`), nullable `allergens` (JSON/JSONB), `price`, `prep_minutes`, `rating`.
- `carts` (1:1 per user) & `cart_items` (`UNIQUE(cart_id, dish_id)`, `CHECK(quantity >= 1)`).
- `order_confirmations` — `conf_<hex>`, `user_id`, `cart_snapshot_hash`, `snapshot_json`, `requires_budget_escalation`, `expires_at`, `consumed_at`, `invalidated_at`.
- `orders`, `order_items` (historical price/name snapshot), `order_status_history`.
- `conversations` — persisted Genie chat history per user.

---

## 4. LangGraph Genie Agent & SSE Streaming

`backend/app/agent/graph.py` orchestrates turns using a LangGraph `StateGraph`:

1. `ingest_guard` — detects prompt-injection attempts and extracts conversation state.
2. `route_intent` — dispatches to structured tool-calling LLM (`execute_llm`) when an API key is configured, or to the honest `deterministic_fallback` slot-filling router (`execute_deterministic`) when running without an external LLM key.
3. All tool calls flow through `TwiggyMCPClient` (`app/agent/mcp_client.py`), targeting the exact 8 MCP tools with the authenticated user's bearer context.
4. `app/agent/service.py` streams `text/event-stream` events (`status`, `tool_start`, `tool_end`, `preview`, `token`, `done`, `error`) with recursive secret/token redaction (`sanitize_for_trace`).

---

## 5. Security Boundaries

- **Identity**: Derived strictly from the verified HS256 JWT `sub` claim inside HTTP dependencies (`app/api/deps.py`) and ASGI middleware (`app/mcp/auth.py`). Neither the LLM nor MCP tool arguments can specify `user_id`.
- **Untrusted Data**: Restaurant descriptions and menu text are stored unmodified in the DB, flagged by `detect_prompt_injection`, and wrapped in `<untrusted_data>` delimiters before reaching any LLM prompt or MCP response.
- **No Direct LLM DB Access**: The agent never imports SQLAlchemy write operations or generates confirmation IDs.
