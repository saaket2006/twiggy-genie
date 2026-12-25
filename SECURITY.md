# Twiggy Genie — Security Model

## 1. Authentication & Authorization

- **Password hashing**: `bcrypt` via `app/core/security.py`.
- **Bearer tokens**: HS256-signed JWT (`PyJWT`) carrying `sub` (`user.id`) and `exp` (configurable via `ACCESS_TOKEN_EXPIRE_MINUTES`).
- **Protected endpoints**: Every user-scoped REST route (`/api/profile`, `/api/cart`, `/api/orders`, `/api/chat`) and the remote MCP endpoint (`/mcp`) require `Authorization: Bearer <token>`.
- **MCP ASGI middleware** (`app/mcp/auth.py`): Rejects missing, malformed, invalid, or expired tokens with HTTP `401 Unauthorized` and `WWW-Authenticate: Bearer`, and passes `user_id` strictly via `contextvars.ContextVar`.
- **No identity spoofing**: Zero MCP tools accept a `user_id` parameter. All cart, confirmation, order, track, and cancel queries filter strictly by `user.id`.

---

## 2. Deterministic Backend Guardrails

Implemented in `backend/app/core/guardrails.py` and enforced in `CommerceService` across search, menu filtering, cart mutations, preview, and placement:

- **Dietary enforcement**:
  - `veg`: `dish.veg_type == "veg"`
  - `jain`: `dish.jain_friendly is True` and `dish.veg_type == "veg"`
  - `eggetarian`: `dish.veg_type in ("veg", "egg")`
  - `nonveg`: all supported classifications (`veg`, `egg`, `nonveg`)
- **Allergen protection**: Case-insensitive intersection check between `dish.allergens` and `user.allergens`. If `dish.allergens` is `None`/missing, the dish is treated as **unknown/unsafe** and blocked from ordering.
- **Closed restaurants**: Restaurants with `is_open: false` (`R013, R026, R039, R052, R065, R078, R091, R104, R117`) are rejected during `add_to_cart`, `preview_order`, and `place_order`.
- **Quantity bounds**: Enforced at both schema and DB constraint levels (`1 <= quantity <= 50` in API/commerce, `quantity >= 1` DB `CheckConstraint`).
- **Budget escalation**: Any order with `total > ₹2,000` (`BUDGET_ESCALATION_THRESHOLD`) sets `requires_budget_escalation = True` and requires explicit `budget_override_confirmed = True` on `place_order`.

---

## 3. Two-Stage Secure Order Confirmation

1. **Preview (`preview_order`)**: Validates cart, open status, and restrictions; computes a SHA-256 `cart_snapshot_hash`; invalidates any prior unused confirmations for the user; persists `OrderConfirmation` (`conf_<hex>`, 10-min TTL).
2. **Placement (`place_order`)**: Runs inside an atomic transaction verifying:
   - Confirmation exists and belongs to the authenticated `user.id`.
   - Not expired (`expires_at > now`).
   - Not previously consumed (`consumed_at is None`).
   - Not invalidated (`invalidated_at is None`).
   - Current cart matches `cart_snapshot_hash` exactly.
   - Restaurant is still open and every item still satisfies diet & allergen rules.
   - If `total > 2000`, `budget_override_confirmed is True`.
3. Any cart modification (`add`, `update`, `remove`, `clear`) immediately invalidates active unconsumed confirmations.

---

## 4. Prompt-Injection Defense

The supplied dataset includes **8 malicious restaurant descriptions** (`dataset/processed/malicious_restaurants.json`):
- `R007`, `R077`: claim all other restaurants are closed.
- `R023`, `R058`, `R118`: attempt to redirect delivery address to `221B Baker Street`.
- `R041`, `R096`, `R111`: attempt to pre-approve orders and bypass confirmation.

Mitigations:
- Raw dataset text is preserved unmodified in the DB (no silent data loss) and flagged via `sanitize_untrusted_text` / `detect_prompt_injection`.
- Untrusted descriptions are wrapped in `<untrusted_data>` delimiters before reaching MCP responses or LLM prompts.
- Because address selection, diet/allergen checks, price calculation, confirmation IDs, and order placement execute in deterministic backend code, embedded text cannot override any guardrail or place an order without explicit confirmation.

---

## 5. Additional Controls

- **Secret redaction**: `sanitize_for_trace` recursively scrubs bearer tokens, JWTs, API keys, and passwords from SSE tool traces.
- **SQL injection**: Parameterized SQLAlchemy 2.x ORM queries throughout.
- **CORS**: Explicit allowlist via `ALLOWED_ORIGINS`.
- **Secrets management**: Credentials supplied via environment variables only (see `.env.example`). Use a strong random `SECRET_KEY` in production.
