# Known Limitations & Honest Trade-offs

This document transparently lists current architectural, operational, and evaluation limitations in Twiggy Genie.

1. **Deterministic Fallback vs. Live LLM Reasoning**
   - When no `GOOGLE_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY` is configured, Genie runs in `deterministic_fallback` mode (`rule_based` intent router).
   - Fallback mode executes the **exact same 8 MCP tools and database rules**, so safety and determinism are preserved, but natural-language understanding is narrower than a live tool-calling LLM on highly ambiguous or free-form phrasing.
   - Optional LLM packages (`langchain-google-genai`, `langchain-openai`, `langchain-anthropic`) are not forced into the core runtime image unless uncommented/installed.

2. **Simulated Payments, Delivery & Kitchen Status**
   - There is no real payment gateway, restaurant POS integration, or GPS courier tracking.
   - Order status advances deterministically on elapsed wall-clock time (`ORDER_SIMULATOR_STEP_SECONDS`, default `15s`).
   - Delivery ETAs use great-circle Haversine distance (`TRAVEL_SPEED_KMH=17.0`, `PICKUP_BUFFER_MINUTES=4`), not live road routing or traffic.

3. **SQLite vs. PostgreSQL Concurrency**
   - SQLite is supported for fast local development and CI tests, but PostgreSQL 16 is recommended for multi-user deployments due to stronger row-level locking, `JSONB` support, and concurrent write handling.

4. **In-Process / Stateless MCP Defaults**
   - FastMCP runs with `stateless_http=True`. Persistent MCP session subscriptions and server-initiated notifications are not currently implemented.
   - When running isolated pytest SQLite databases whose bind differs from global `SessionLocal`, `TwiggyMCPClient` falls back to `app.commerce.service` so test transactions remain isolated.

5. **Dataset Scope & Static Catalog**
   - Catalog data is seeded from the read-only `twiggy_genie_dataset/` (120 restaurants, 3,000 dishes across 6 Indian cities). There is no restaurant-owner admin UI for live menu editing or inventory depletion.
   - Restaurant descriptions include 8 adversarial prompt-injection test rows; these are intentionally preserved in the DB and neutralized at the MCP/agent trust boundary rather than deleted.

6. **Single-Restaurant Cart Model**
   - Each user has one active cart scoped to a single restaurant (`carts.user_id` unique constraint). Switching restaurants clears the previous cart before adding items from the new restaurant.
