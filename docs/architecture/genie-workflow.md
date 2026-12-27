# Genie LangGraph Workflow

Multi-turn stateful agent orchestration inside [`backend/app/agent/graph.py`](../../backend/app/agent/graph.py) and [`backend/app/agent/service.py`](../../backend/app/agent/service.py).

```mermaid
flowchart TD
    Start(["POST /api/chat (SSE)"]) --> Load["Load User Profile & Conversation History"]
    Load --> Guard["ingest_guard\nSanitize input & bind untrusted-data rules"]
    Guard --> Mode{"LLM API key configured\n& provider enabled?"}

    Mode -->|"Yes (gemini / openai / anthropic)"| LLMLoop["LLM Tool-Calling Loop\n(max 6 iterations, bound to 8 MCP tools)"]
    Mode -->|"No (deterministic_fallback)"| Parse["route_intent\nDeterministic intent parser"]

    LLMLoop --> WrapDesc["Wrap restaurant descriptions\nas untrusted data"]
    WrapDesc --> BlockSameTurn{"place_order without prior\nturn active_confirmation_id?"}
    BlockSameTurn -->|"Yes"| Reject["Block tool call & set\nconfirmed_before_order=false"]
    BlockSameTurn -->|"No"| MCPExec["Execute via TwiggyMCPClient"]

    Parse --> Action{"Parsed Action"}
    Action -->|"clarify"| Clarify["Ask clarification question"]
    Action -->|"view_cart / clear_cart"| CartOp["Call view_cart / clear_cart"]
    Action -->|"remove_item / update_quantity"| EditCart["Modify cart & re-preview if updated"]
    Action -->|"cheaper_alternative"| Cheaper["Search lower-price safe dish"]
    Action -->|"track_order / cancel_order"| OrderOp["Call track_order / cancel_order"]
    Action -->|"confirm_order"| ConfirmCheck{"Active preview &\nbudget override ok?"}
    ConfirmCheck -->|"Yes"| Place["Call place_order"]
    ConfirmCheck -->|"No"| AskConfirm["Request explicit confirmation /\nbudget override"]
    Action -->|"search_and_order"| Search["search_restaurants -> get_menu\nApply strict diet & allergen checks"]

    Search --> Conflict{"Dish conflicts with\ndiet/allergens?"}
    Conflict -->|"Yes"| Refuse["Refuse unsafe dish &\noffer safe alternatives"]
    Conflict -->|"No"| AddPrev["add_to_cart -> preview_order\n(NEVER auto-place)"]

    MCPExec --> Emit["Emit SSE Events:\nstatus · tool_start · tool_end\npreview · token · done"]
    Clarify & CartOp & EditCart & Cheaper & OrderOp & Place & AskConfirm & Refuse & AddPrev & Reject --> Emit
    Emit --> Save["Persist turn to conversations.messages_json"]
    Save --> End(["SSE stream complete"])
```

## SSE Event Contract

`POST /api/chat` streams newline-delimited Server-Sent Events (`text/event-stream`) with headers `Cache-Control: no-cache`, `Connection: keep-alive`, and `X-Accel-Buffering: no`:

| Event | Purpose |
|---|---|
| `status` | Progress step shown to the user (e.g. "Searching restaurants", "Applying dietary & allergen checks") |
| `tool_start` | MCP tool invocation started (sanitized args) |
| `tool_end` | MCP tool finished (`status`, `summary`, sanitized `data`) |
| `preview` | Order preview payload containing `confirmation_id`, totals, ETA, and `requires_budget_escalation` |
| `token` | Assistant reply chunk |
| `done` | Final metadata (`conversation_id`, `mode`, `provider`, `model`, `transport_used`, `guardrail_flags`) |
| `error` | Safe user-facing error message without stack traces |
