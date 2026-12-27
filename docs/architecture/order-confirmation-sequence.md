# Order Confirmation Sequence Diagram

Two-stage ordering flow ensuring no order can be placed without an explicit, fresh, tamper-evident confirmation ID (and budget override when `total > ₹2,000`).

```mermaid
sequenceDiagram
    actor User
    participant UI as Web UI / Genie Agent
    participant API as REST / MCP Server
    participant Svc as commerce/service.py
    participant DB as Database

    Note over User,DB: Stage 1 - Cart Update & Order Preview
    User->>UI: "Order veg paneer biryani"
    UI->>API: add_to_cart(dish_id, qty)
    API->>Svc: Validate open restaurant, single-restaurant,\ndiet, allergens (NULL fails closed)
    Svc->>DB: Upsert cart_items & invalidate prior confirmations
    Svc-->>UI: Updated cart

    UI->>API: preview_order(delivery_address?)
    API->>Svc: Compute subtotal, delivery fee, ETA,\nand SHA-256 cart_snapshot_hash
    Svc->>DB: INSERT order_confirmations\n(TTL = CONFIRMATION_TTL_MINUTES,\nrequires_budget_escalation = total > 2000)
    Svc-->>UI: {confirmation_id, expires_at, total, requires_budget_escalation}
    UI-->>User: Render OrderPreviewCard\n(wait for explicit user turn)

    Note over User,DB: Stage 2 - Explicit User Confirmation & Atomic Placement
    alt User modifies cart before confirming
        User->>UI: "Make it two" / add/remove item
        UI->>API: update/add/remove cart item
        Svc->>DB: Set invalidated_at on old confirmation_id
        Note right of DB: Old confirmation_id can no longer be used!
    end

    User->>UI: "Yes, place the order" (+ budget override if > ₹2,000)
    UI->>API: place_order(confirmation_id, budget_override_confirmed)
    API->>Svc: Atomic validation transaction
    Svc->>DB: SELECT order_confirmations by id
    Svc->>Svc: Verify: owner == user.id,\nnot expired, not consumed, not invalidated,\nSHA-256 cart hash matches, restaurant open,\ndiet & allergen safe, budget override if total > 2000
    alt All checks pass
        Svc->>DB: Mark consumed_at, INSERT orders (unique confirmation_id),\norder_items, order_status_history(PLACED), clear cart
        Svc-->>UI: 201 {order_id, status: "PLACED", total, eta_minutes}
        UI-->>User: Order confirmed!
    else Any check fails
        Svc-->>UI: 4xx CommerceError (no order created)
        UI-->>User: Explain reason & ask to re-preview
    end
```

## Safeguards Against Bypass & Replay

- **Single-use**: Enforced by both `consumed_at` check and a database `UNIQUE` constraint on `orders.confirmation_id`.
- **Tamper-evident**: SHA-256 `cart_snapshot_hash` detects any cart mutation between preview and placement.
- **Same-turn AI block**: In LLM tool-calling mode, [`backend/app/agent/graph.py`](../../backend/app/agent/graph.py) blocks `place_order` if `active_confirmation_id` was not already present before the user's current turn.
- **Budget escalation**: Any order totaling more than `BUDGET_ESCALATION_THRESHOLD` (`₹2,000`) requires `budget_override_confirmed=true`.
