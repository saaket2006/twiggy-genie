# Order Lifecycle State Machine

Deterministic time-based order progression implemented in [`backend/app/commerce/simulator.py`](../../backend/app/commerce/simulator.py) and enforced by [`backend/app/commerce/service.py`](../../backend/app/commerce/service.py).

```mermaid
stateDiagram-v2
    [*] --> PLACED : place_order() succeeds\n(t = 0s)
    PLACED --> ACCEPTED : elapsed >= 1 × step_seconds
    ACCEPTED --> PREPARING : elapsed >= 2 × step_seconds
    PREPARING --> OUT_FOR_DELIVERY : elapsed >= 3 × step_seconds
    OUT_FOR_DELIVERY --> DELIVERED : elapsed >= 4 × step_seconds

    PLACED --> CANCELLED : cancel_order()
    ACCEPTED --> CANCELLED : cancel_order()
    PREPARING --> CANCELLED : cancel_order()

    DELIVERED --> [*]
    CANCELLED --> [*]
```

## Transition Rules

- **Step Interval**: Controlled by `ORDER_SIMULATOR_STEP_SECONDS` (default: `15` seconds).
- **Status History**: Every status transition appends an immutable record to `order_status_history` with a human-readable `note` and UTC timestamp.
- **Cancellation Window**: `CANCELLABLE_STATUSES = {"PLACED", "ACCEPTED", "PREPARING"}`. Attempting to cancel an order in `OUT_FOR_DELIVERY`, `DELIVERED`, or `CANCELLED` is rejected with a domain error.
- **Deterministic ETA Formula** ([`backend/app/commerce/eta.py`](../../backend/app/commerce/eta.py)):

```text
ETA = prep_minutes + max(5, round((haversine_km / TRAVEL_SPEED_KMH) * 60 + PICKUP_BUFFER_MINUTES))
```

Defaults: `TRAVEL_SPEED_KMH = 17.0`, `PICKUP_BUFFER_MINUTES = 4`.

- **Delivery Fee Tiers**:
  - Subtotal `< ₹300`: `₹29`
  - Subtotal `₹300` – `₹599`: `₹19`
  - Subtotal `≥ ₹600`: `₹0` (Free delivery)
