# REST API Reference

Base URL (local): `http://127.0.0.1:8000`
Interactive OpenAPI docs: `http://127.0.0.1:8000/docs`

All protected endpoints require:

```http
Authorization: Bearer <jwt-token>
```

---

## Health & Readiness

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Returns app status, database probe (`SELECT 1`), and `mcp_mounted` flag. |
| `GET` | `/api/ready` | Public | Readiness probe used by container `HEALTHCHECK` and Compose `depends_on: condition: service_healthy`. |

---

## Authentication (`/api/auth`)

Source: [`backend/app/api/auth.py`](../../backend/app/api/auth.py)

| Method | Path | Auth | Status | Request / Response |
|---|---|---|---|---|
| `POST` | `/api/auth/signup` | Public | `201` | Body: `{name, email, password, city, delivery_address, lat?, lng?, diet, allergens, default_budget}`. Returns `{token, token_type: "bearer", user}`. |
| `POST` | `/api/auth/login` | Public | `200` | Body: `{email, password}`. Returns `{token, token_type: "bearer", user}`. |
| `GET` | `/api/auth/me` | Bearer | `200` | Returns the authenticated `UserResponse`. |

---

## Profile (`/api/profile`)

Source: [`backend/app/api/profile.py`](../../backend/app/api/profile.py)

| Method | Path | Auth | Status | Request / Response |
|---|---|---|---|---|
| `GET` | `/api/profile` | Bearer | `200` | Returns the current user's profile (`diet`, `allergens`, `city`, `delivery_address`, `lat`, `lng`, `default_budget`). |
| `PUT` | `/api/profile` | Bearer | `200` | Updates user profile preferences and coordinates. |

---

## Evaluation Token (`/api/eval`)

Source: [`backend/app/api/eval.py`](../../backend/app/api/eval.py)

| Method | Path | Auth | Status | Request / Response |
|---|---|---|---|---|
| `POST` | `/api/eval/token` | Public (gated by `EVAL_TOKEN_ENABLED`) | `200` | Body: `{"diet", "allergens", "city", "budget"}`. Creates an isolated user and returns `{"token": "..."}`. |

---

## Restaurants & Menus (`/api/restaurants`)

Source: [`backend/app/api/restaurants.py`](../../backend/app/api/restaurants.py)

| Method | Path | Auth | Query Parameters |
|---|---|---|---|
| `GET` | `/api/restaurants` | Bearer | `city`, `cuisine`, `query`, `min_rating` (`0–5`), `max_price_band` (`1–4`), `open_only`, `max_eta_minutes` (`>= 1`) |
| `GET` | `/api/restaurants/{restaurant_id}` | Bearer | — |
| `GET` | `/api/restaurants/{restaurant_id}/menu` | Bearer | `veg_only`, `jain_only`, `max_spice` (`0–5`), `max_price` (`>= 1`), `exclude_allergens` (CSV), `include_filtered_out` |

---

## Cart (`/api/cart`)

Source: [`backend/app/api/cart.py`](../../backend/app/api/cart.py)

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/cart` | Bearer | Returns itemized cart, totals, delivery fee, ETA, budget warning, and active confirmation ID. |
| `POST` | `/api/cart/items` | Bearer | Body: `{dish_id, quantity}`. Enforces open restaurant, single-restaurant cart, diet, and allergen rules. Invalidates prior confirmations. |
| `PATCH` | `/api/cart/items/{dish_id}` | Bearer | Body: `{quantity}`. Updates quantity and invalidates prior confirmations. |
| `DELETE` | `/api/cart/items/{dish_id}` | Bearer | Removes one dish from the cart and invalidates prior confirmations. |
| `DELETE` | `/api/cart` | Bearer | Empties the cart. |

---

## Orders (`/api/orders`)

Source: [`backend/app/api/orders.py`](../../backend/app/api/orders.py)

| Method | Path | Auth | Status | Description |
|---|---|---|---|---|
| `POST` | `/api/orders/preview` | Bearer | `200` | Optional body: `{delivery_address?}`. Generates single-use `confirmation_id` with SHA-256 cart hash and TTL. Sets `requires_budget_escalation=true` if `total > 2000`. |
| `POST` | `/api/orders` | Bearer | `201` | Body: `{confirmation_id, budget_override_confirmed}`. Atomically validates and places the order. |
| `GET` | `/api/orders` | Bearer | `200` | Lists orders belonging to the authenticated user. |
| `GET` | `/api/orders/{order_id}` | Bearer | `200` | Returns order details (strictly owner-scoped). |
| `GET` | `/api/orders/{order_id}/track` | Bearer | `200` | Advances and returns deterministic simulated status (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`) and history. |
| `POST` | `/api/orders/{order_id}/cancel` | Bearer | `200` | Optional body: `{reason?}`. Allowed only in `PLACED`, `ACCEPTED`, or `PREPARING`. |

---

## Genie Chat & Conversations

Source: [`backend/app/api/chat.py`](../../backend/app/api/chat.py)

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/chat` | Bearer | Body: `{message, conversation_id?}`. Streams SSE (`text/event-stream`) events: `status`, `tool_start`, `tool_end`, `preview`, `token`, `done`, `error`. |
| `GET` | `/api/conversations` | Bearer | Lists the authenticated user's persisted conversations ordered by `updated_at DESC`. |

---

## Error Format

Domain errors (`CommerceError`) return:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable explanation",
    "details": {}
  },
  "detail": "Human-readable explanation"
}
```
