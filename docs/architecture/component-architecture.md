# Component Architecture

Module-level breakdown of the frontend and backend components inside Twiggy Genie.

```mermaid
flowchart TB
    subgraph FE["frontend/src/"]
        Pages["Pages\nAuthPage · DashboardPage · GeniePage\nOrdersPage · ProfilePage"]
        Comps["Components\nLayout · RestaurantCard · MenuDrawer\nCartDrawer · GenieChatPanel\nOrderPreviewCard · OrderStepper · ToolTrace"]
        Ctx["Context Providers\nAuthContext · CartContext · ToastContext"]
        Lib["Client Libraries\napi.ts · sse.ts · format.ts · constants.ts"]
    end

    subgraph BE_API["backend/app/api/"]
        Routers["auth · profile · eval · restaurants\ncart · orders · chat · health · deps"]
    end

    subgraph BE_Agent["backend/app/agent/"]
        Svc["service.py\n(SSE Orchestrator)"]
        Graph["graph.py\n(LangGraph Workflow)"]
        LLMMod["llm.py\n(Provider Resolution & Intent Parser)"]
        MCPCli["mcp_client.py\n(HTTP -> Embedded -> Service Fallback)"]
        State["state.py\n(GenieState & Injection Guards)"]
    end

    subgraph BE_MCP["backend/app/mcp/"]
        MCPAuth["auth.py\n(MCPBearerAuthMiddleware + ContextVar)"]
        MCPServer["server.py\n(FastMCP + 8 Tools)"]
    end

    subgraph BE_Core["backend/app/commerce/ & backend/app/core/"]
        CommSvc["commerce/service.py"]
        ETA["commerce/eta.py\n(Haversine + Fee Tiers)"]
        Sim["commerce/simulator.py\n(Deterministic Status Progression)"]
        Exc["commerce/exceptions.py"]
        AuthSvc["services/auth_service.py"]
        Sec["core/security.py · core/config.py\ncore/database.py · core/guardrails.py"]
    end

    subgraph BE_Models["backend/app/models/"]
        ORM["user.py · catalog.py\ncommerce.py · conversation.py"]
    end

    Pages --> Comps
    Pages --> Ctx
    Comps --> Lib
    Ctx --> Lib
    Lib --> Routers

    Routers --> AuthSvc
    Routers --> CommSvc
    Routers --> Svc
    Svc --> Graph
    Graph --> LLMMod
    Graph --> MCPCli
    Graph --> State
    MCPCli --> MCPServer
    MCPAuth --> MCPServer
    MCPServer --> CommSvc
    AuthSvc --> Sec
    CommSvc --> ETA
    CommSvc --> Sim
    CommSvc --> Exc
    CommSvc --> Sec
    CommSvc --> ORM
    AuthSvc --> ORM
```

## Module Responsibilities

| Layer | Path | Primary Responsibility |
|---|---|---|
| UI Pages & Components | [`frontend/src/`](../../frontend/src) | Responsive ordering UI, chat panel, live SSE tool trace, confirmation card, order stepper |
| REST API | [`backend/app/api/`](../../backend/app/api) | FastAPI HTTP routes, request validation, bearer auth dependencies, SSE `/api/chat` |
| Remote MCP Server | [`backend/app/mcp/`](../../backend/app/mcp) | Streamable HTTP `/mcp` mount, Bearer middleware, ContextVar isolation, 8 FastMCP tools |
| Genie Agent | [`backend/app/agent/`](../../backend/app/agent) | Stateful multi-turn LangGraph orchestration, prompt-injection scrubbing, optional LLM tool loop |
| Commerce Core | [`backend/app/commerce/`](../../backend/app/commerce) | Restaurant/menu filtering, cart rules, confirmation hashing, ETA, fees, order simulation |
| Core & Auth | [`backend/app/core/`](../../backend/app/core) | Settings, SQLAlchemy engine/session, bcrypt/JWT, security guardrails |
| ORM Models | [`backend/app/models/`](../../backend/app/models) | 10 relational tables compatible with PostgreSQL JSONB and SQLite JSON |
