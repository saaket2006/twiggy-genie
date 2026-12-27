# Remote MCP Architecture

Architecture of the Twiggy Genie Remote MCP Server mounted at `/mcp` using the official MCP Python SDK (`mcp==1.22.0`).

```mermaid
flowchart TB
    subgraph Callers["MCP Callers"]
        Genie["Genie Agent\n(backend/app/agent/mcp_client.py)"]
        Cursor["Cursor (~/.cursor/mcp.json)"]
        Claude["Claude Desktop (via mcp-remote)"]
        Inspector["MCP Inspector"]
    end

    subgraph ASGI["FastAPI ASGI App (backend/app/main.py)"]
        Mount["Mount at /mcp"]
        AuthMW["MCPBearerAuthMiddleware\n(401 + WWW-Authenticate: Bearer)"]
        CtxVar["ContextVar: _current_user_id"]
        DynApp["_DynamicStreamableApp\n(Stateless Streamable HTTP)"]
    end

    subgraph FastMCP["FastMCP Server (backend/app/mcp/server.py)"]
        T1["search_restaurants"]
        T2["get_menu"]
        T3["add_to_cart"]
        T4["view_cart"]
        T5["preview_order"]
        T6["place_order"]
        T7["track_order"]
        T8["cancel_order"]
        Sanitize["Description Sanitizer\n(<untrusted_description> / notice)"]
    end

    subgraph Core["Shared Commerce Layer"]
        CS["app.commerce.service\n(Single Source of Truth)"]
        DB["PostgreSQL / SQLite"]
    end

    Genie -->|"1. Streamable HTTP\n2. Embedded MCP\n3. Service fallback"| Mount
    Cursor -->|"Streamable HTTP + Bearer"| Mount
    Claude -->|"Streamable HTTP + Bearer"| Mount
    Inspector -->|"Streamable HTTP + Bearer"| Mount

    Mount --> AuthMW
    AuthMW -->|"Valid JWT"| CtxVar
    CtxVar --> DynApp
    DynApp --> FastMCP

    T1 & T2 --> Sanitize
    T1 & T2 & T3 & T4 & T5 & T6 & T7 & T8 --> CS
    CS --> DB
```

## Transport Details

- **SDK**: Official `mcp` Python SDK (`FastMCP`), pinned at `mcp==1.22.0` in [`backend/requirements.txt`](../../backend/requirements.txt).
- **Mode**: Stateless Streamable HTTP (`stateless_http=True`, `json_response=True`).
- **Path**: Mounted at `/mcp` (`streamable_http_path="/"`).
- **Lifespan**: Managed by `get_mcp_lifespan()` inside FastAPI's `lifespan` context manager in [`backend/app/main.py`](../../backend/app/main.py).
- **Agent Fallback Priority**: [`TwiggyMCPClient`](../../backend/app/agent/mcp_client.py) tries Streamable HTTP first (when `MCP_INTERNAL_URL` is reachable), then embedded in-process invocation of the registered MCP tool handlers using the exact same `authenticated_user_context(user.id)` ContextVar, and falls back to direct `commerce_service` only in isolated test DB bindings.
