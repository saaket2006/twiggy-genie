# Data Flow & Security Boundaries

Trust boundaries, untrusted-input handling, and defense-in-depth controls across Twiggy Genie.

```mermaid
flowchart LR
    subgraph Zone0["Zone 0 — Untrusted External World"]
        UserIn["User Browser / Chat Input"]
        ExtClient["External MCP Client"]
        ThirdParty["Untrusted Restaurant Descriptions\n(8 malicious prompt-injection rows\nin dataset)"]
        ExtLLM["External LLM API\n(optional)"]
    end

    subgraph Zone1["Zone 1 — Edge & Auth Boundary"]
        CORS["CORS Allowlist\n(ALLOWED_ORIGINS)"]
        RateLim["Rate Limiter\n(RATE_LIMIT_ENABLED)"]
        JWT["JWT Bearer Verification\n(HS256 + SECRET_KEY)"]
        EvalGate["Eval Token Gate\n(EVAL_TOKEN_ENABLED)"]
        MCPHost["MCP Transport Security\n(DNS rebinding & allowed hosts)"]
    end

    subgraph Zone2["Zone 2 — Trusted Application Core"]
        Sanitizer["Untrusted Data Delimiter\n& Injection Detector"]
        AgentGuard["Agent Guardrails\n(No same-turn place_order,\nno user_id tool args)"]
        CommCore["Deterministic Commerce Core\n(Diet, Allergen NULL=unsafe,\nSnapshot Hash, Budget > ₹2,000)"]
    end

    subgraph Zone3["Zone 3 — Persistent Data Boundary"]
        DB["PostgreSQL 16\n(Loopback-only port,\nFK/UNIQUE/CHECK constraints)"]
    end

    UserIn --> CORS --> RateLim --> JWT
    ExtClient --> MCPHost --> JWT
    ThirdParty -->|"Read from DB\nwrapped as untrusted"| Sanitizer
    JWT --> AgentGuard
    JWT --> CommCore
    AgentGuard -.->|"Sanitized prompts &\nwrapped descriptions"| ExtLLM
    Sanitizer --> AgentGuard
    AgentGuard --> CommCore
    CommCore --> DB
```

## Key Security Controls by Boundary

| Boundary | Control | Code Location |
|---|---|---|
| Edge → API | CORS origin allowlist & optional rate limiting | [`backend/app/main.py`](../../backend/app/main.py), [`backend/app/core/config.py`](../../backend/app/core/config.py) |
| Edge → `/mcp` | Bearer JWT auth (`401` + `WWW-Authenticate: Bearer`) & ContextVar isolation | [`backend/app/mcp/auth.py`](../../backend/app/mcp/auth.py) |
| Untrusted Data → LLM | Restaurant descriptions wrapped in untrusted XML-style delimiters + `untrusted_data_notice`; injection patterns flagged and stripped from display | [`backend/app/mcp/server.py`](../../backend/app/mcp/server.py), [`backend/app/agent/state.py`](../../backend/app/agent/state.py) |
| Agent → Commerce | No `user_id` parameter on any tool; same-turn `preview_order` → `place_order` blocked; strict diet never weakened by user chat | [`backend/app/agent/graph.py`](../../backend/app/agent/graph.py) |
| Commerce → DB | Single-use SHA-256 confirmation IDs, `UNIQUE(confirmation_id)`, `CHECK (quantity >= 1)`, `dishes.allergens IS NULL` fails closed | [`backend/migrations/versions/0001_initial_schema.py`](../../backend/migrations/versions/0001_initial_schema.py), [`backend/app/commerce/service.py`](../../backend/app/commerce/service.py) |
