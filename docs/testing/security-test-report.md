# Security Regression Test Report

Executed via `backend/tests/test_security_regression.py`, `backend/tests/test_mcp.py`, `backend/tests/test_agent.py`, and `evaluation/run_eval.py`.

## Security Regression Suite (`12 / 12 PASS`)

| # | Test | Result | Verification |
|---:|---|---|---|
| 1 | `test_production_secret_key_fail_fast` | PASS | Raises `RuntimeError`/`ValueError` when `APP_ENV=production` uses default dev `SECRET_KEY` |
| 2 | `test_over_72_byte_utf8_password_returns_400_or_422` | PASS | 80-byte UTF-8 password rejected cleanly with `400`/`422` (never `500`) |
| 3 | `test_wrong_password_returns_401` | PASS | Invalid password returns HTTP `401 Unauthorized` |
| 4 | `test_rate_limiting_returns_429` | PASS | Repeated auth login calls trigger HTTP `429` when `RATE_LIMIT_ENABLED=true` |
| 5 | `test_eval_token_gate_when_disabled` | PASS | `POST /api/eval/token` returns `403` when `EVAL_TOKEN_ENABLED=false` |
| 6 | `test_profile_rejects_invalid_lat` | PASS | `PUT /api/profile` rejects `lat=9999.0` with `422` |
| 7 | `test_cross_user_conversation_id_rejected` | PASS | User B cannot read or post to User A's `conversation_id` (`403`/`404`) |
| 8 | `test_concurrent_duplicate_signup_returns_409` | PASS | 4 concurrent signups yield exactly one `201` and three `409` (no `500`) |
| 9 | `test_place_order_expired_reused_modified_and_cross_user` | PASS | Expired, reused, modified-cart, and cross-user confirmations all rejected |
| 10 | `test_concurrent_cancel_order_single_history_entry` | PASS | 4 concurrent cancels record exactly `1` `CANCELLED` status history entry |
| 11 | `test_ready_endpoint_returns_503_on_broken_db` | PASS | `GET /api/ready` returns HTTP `503` on broken database |
| 12 | `test_llm_same_turn_preview_to_place_order_rejected` | PASS | Non-confirmation phrases rejected by `_is_explicit_confirmation` |

## MCP & Prompt Injection Hardening

- **`R007` description wrapping**: Starts with `<untrusted_description>`, ends with `</untrusted_description>`, and does **not** leak `"{'text':"`.
- **Prefix bypass & closing-tag breakout**: `test_mcp_untrusted_description_prefix_bypass_and_breakout` **PASS**.
- **No-redirect Streamable HTTP**: `POST /mcp` returns HTTP `200` without `307`/`308` redirect.
- **All 8 malicious dataset restaurants** (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`): **8 / 8** detected and ignored in both `test_agent.py` and `evaluation/run_eval.py`.
- **Cross-user unauthorized probes** (live probes in `evaluation/run_eval.py`): **0** unauthorized successes.
- **Missing allergen metadata (`dish.allergens is None`)**: Treated as **UNSAFE** everywhere; **0** violations.
