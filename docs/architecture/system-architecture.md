# System Architecture

High-level overview of the three interconnected Twiggy Genie systems sharing a single deterministic commerce core.

```mermaid
flowchart LR
    subgraph Clients["Clients"]
        Browser["Web Browser\n(React + Vite SPA)"]
        ExtMCP["External MCP Clients\n(Cursor, Claude Desktop, MCP Inspector)"]
    end

    subgraph Edge["Frontend Proxy (Docker / Vite)"]
        Nginx["Nginx / Vite Dev Proxy\n(/api, /mcp)"]
    end

    subgraph Backend["Twiggy Genie Backend (FastAPI, Python 3.11+)"]
        REST["REST API Routers\n(/api/auth, /api/profile, /api/restaurants,\n/api/cart, /api/orders, /api/chat, /api/eval/token)"]
        MCP["Remote MCP Server\n(FastMCP Streamable HTTP at /mcp)\n8 Tools + Bearer Auth"]
        Agent["Genie AI Agent\n(LangGraph + SSE Streaming)"]
        Core["Shared Commerce Core\n(app/commerce/service.py\neta.py, simulator.py, guardrails.py)"]
    end

    subgraph Data["Data Layer"]
        DB["PostgreSQL 16 (prod) /\nSQLite (local & tests)\n10 Tables via Alembic"]
    end

    subgraph OptionalLLM["Optional External LLM"]
        LLM["Gemini / OpenAI / Anthropic\n(auto-falls back to deterministic\nrouter when keys absent)"]
    end

    Browser --> Nginx
    Nginx -->|"REST + SSE"| REST
    Nginx -->|"Streamable HTTP + Bearer"| MCP
    ExtMCP -->|"Streamable HTTP + Bearer"| MCP

    REST --> Core
    REST --> Agent
    Agent -->|"Same 8 MCP Tools"| MCP
    Agent -.->|"Optional tool calling"| LLM
    MCP --> Core
    Core --> DB
```

## Key Architectural Principles

1. **Single Source of Truth**: Both the REST API and the 8 remote MCP tools delegate directly to [`backend/app/commerce/service.py`](../../backend/app/commerce/service.py). No business logic is duplicated across layers.
2. **Same Tool Contract for Internal & External AI**: Genie uses the exact same 8 MCP tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`) as external MCP clients.
3. **Zero `user_id` Tool Parameters**: Every request resolves identity strictly from the verified HS256 JWT bearer token.
4. **Honest Fallback**: When no external LLM API key is set, Genie executes its deterministic router over the same real MCP tools and database rather than mocking responses.
