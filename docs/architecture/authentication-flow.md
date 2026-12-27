# Authentication Flow

Token issuance, validation, and user-context propagation across REST endpoints, SSE chat, and the remote MCP server.

```mermaid
sequenceDiagram
    actor User
    participant Client as Web App / External Client
    participant AuthAPI as FastAPI Auth Routes
    participant Sec as core/security.py (bcrypt + PyJWT)
    participant DB as Database (users)
    participant REST as Protected REST / SSE Route
    participant MCPMW as MCPBearerAuthMiddleware
    participant MCPTool as FastMCP Tool (no user_id arg)

    alt Signup
        User->>Client: Enter profile & password
        Client->>AuthAPI: POST /api/auth/signup
        AuthAPI->>Sec: Hash password (bcrypt)
        AuthAPI->>DB: INSERT user (unique email)
        AuthAPI->>Sec: Sign HS256 JWT (sub=user.id, exp)
        AuthAPI-->>Client: 201 {token, token_type, user}
    else Login
        User->>Client: Enter email & password
        Client->>AuthAPI: POST /api/auth/login
        AuthAPI->>DB: SELECT user by email
        AuthAPI->>Sec: Verify bcrypt hash
        AuthAPI->>Sec: Sign HS256 JWT (sub=user.id, exp)
        AuthAPI-->>Client: 200 {token, token_type, user}
    else Eval Token (when enabled)
        Client->>AuthAPI: POST /api/eval/token {diet, allergens, city, budget}
        AuthAPI->>DB: INSERT isolated eval user
        AuthAPI->>Sec: Sign HS256 JWT (sub=eval_user.id, exp)
        AuthAPI-->>Client: 200 {token}
    end

    Note over Client,REST: Protected REST / SSE Request
    Client->>REST: Authorization: Bearer <jwt>
    REST->>Sec: Decode & verify HS256 JWT
    REST->>DB: Load User by sub
    alt Valid token
        REST-->>Client: 200 / SSE stream (scoped to current_user)
    else Missing / Invalid / Expired
        REST-->>Client: 401 Unauthorized
    end

    Note over Client,MCPTool: Remote MCP Request (/mcp)
    Client->>MCPMW: POST /mcp + Authorization: Bearer <jwt>
    MCPMW->>Sec: Decode & verify HS256 JWT
    MCPMW->>DB: Load User by sub
    alt Valid token
        MCPMW->>MCPTool: Set ContextVar(_current_user_id)
        MCPTool->>DB: commerce_service(db, user, ...)
        MCPTool-->>Client: JSON-RPC tool response
        MCPMW->>MCPMW: Reset ContextVar in finally block
    else Missing / Invalid / Expired
        MCPMW-->>Client: 401 + WWW-Authenticate: Bearer
    end
```

## Security Properties

- **Passwords**: Hashed with `bcrypt` (plaintext never stored or logged).
- **Tokens**: Signed with HS256 using `SECRET_KEY` and expiring after `ACCESS_TOKEN_EXPIRE_MINUTES` (default 1440 min).
- **MCP Context Isolation**: [`MCPBearerAuthMiddleware`](../../backend/app/mcp/auth.py) stores `user.id` in a `contextvars.ContextVar` for the duration of the request and always resets it in `finally`.
- **No Identity Spoofing**: Neither REST handlers nor MCP tools trust a client-supplied `user_id`.
