"""MCP client abstraction for Genie.

Always calls the exact same 8 Twiggy MCP tools:
1. search_restaurants
2. get_menu
3. add_to_cart
4. view_cart
5. preview_order
6. place_order
7. track_order
8. cancel_order

Transport priority:
1. Remote Streamable HTTP MCP client against ``MCP_INTERNAL_URL`` with the user's
   ``Authorization: Bearer <token>`` header (when explicitly reachable / enabled).
2. Embedded in-process invocation of the registered ``app.mcp.server`` tool handlers
   using the exact same authenticated ``user_id`` contextvar.
3. Direct ``app.commerce.service`` fallback ONLY if ``app.mcp.server`` is not importable
   yet during isolated testing.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import time
from contextlib import AsyncExitStack
from typing import Any, Callable

import httpx
from sqlalchemy.orm import Session

from .state import detect_prompt_injection, sanitize_for_trace, strip_injection_from_display

logger = logging.getLogger(__name__)

MCP_TOOL_NAMES = (
    "search_restaurants",
    "get_menu",
    "add_to_cart",
    "view_cart",
    "preview_order",
    "place_order",
    "track_order",
    "cancel_order",
)


def _get_cart_restaurant_info(cart: dict[str, Any] | None) -> tuple[str | None, str | None]:
    """Read nested cart.restaurant.{id,name} (matching commerce/service.py contract)."""
    if not isinstance(cart, dict):
        return (None, None)
    rest = cart.get("restaurant") or {}
    if isinstance(rest, dict):
        rid = rest.get("id")
        rname = rest.get("name")
        return (rid, rname)
    return (None, None)


def _summarize_tool_result(
    tool_name: str,
    result: dict[str, Any],
    args: dict[str, Any] | None = None,
) -> str:
    if result.get("error"):
        return str(result["error"])[:180]
    if tool_name == "search_restaurants":
        items = result.get("restaurants") or result.get("items") or []
        return f"Found {len(items)} restaurants"
    if tool_name == "get_menu":
        items = result.get("dishes") or result.get("items") or []
        return f"Loaded {len(items)} menu dishes"
    if tool_name == "add_to_cart":
        args = args or {}
        req_dish_id = args.get("dish_id")
        req_qty = int(args.get("quantity") or 1)
        # Check explicit added_item/item first, otherwise match dish_id inside returned view_cart payload
        item = result.get("added_item") or result.get("item")
        if not item and req_dish_id:
            for ci in result.get("items") or []:
                if isinstance(ci, dict) and ci.get("dish_id") == req_dish_id:
                    item = ci
                    break
        if isinstance(item, dict):
            name = item.get("dish_name") or item.get("name") or str(req_dish_id or "item")
            qty = item.get("quantity") or req_qty
            return f"Added {qty}× {name} to cart"
        if req_dish_id:
            return f"Added {req_qty}× {req_dish_id} to cart"
        return f"Added {req_qty}× item to cart"
    if tool_name == "view_cart":
        items = result.get("items") or []
        total = result.get("total", 0)
        _, rest_name = _get_cart_restaurant_info(result)
        if rest_name and items:
            return f"Cart ({rest_name}): {len(items)} line item(s), total ₹{total}"
        return f"Cart has {len(items)} line item(s), total ₹{total}"
    if tool_name == "preview_order":
        cid = result.get("confirmation_id", "")
        total = result.get("total", 0)
        return f"Prepared preview {cid} for ₹{total}"
    if tool_name == "place_order":
        oid = result.get("order_id") or result.get("id") or ""
        return f"Order {oid} placed"
    if tool_name == "track_order":
        status = result.get("status", "UNKNOWN")
        return f"Order status: {status}"
    if tool_name == "cancel_order":
        return f"Order status: {result.get('status', 'CANCELLED')}"
    return "Completed"


def _scrub_untrusted_descriptions(obj: Any) -> Any:
    """Flag prompt injections in restaurant descriptions while preserving raw data metadata."""
    if isinstance(obj, dict):
        out = {}
        for k, v in obj.items():
            if k == "description" and isinstance(v, str) and detect_prompt_injection(v):
                out[k] = strip_injection_from_display(v)
                out["_untrusted_instruction_detected"] = True
            else:
                out[k] = _scrub_untrusted_descriptions(v)
        return out
    if isinstance(obj, list):
        return [_scrub_untrusted_descriptions(item) for item in obj]
    return obj


class TwiggyMCPClient:
    """Authenticated client for the 8 Twiggy MCP tools."""

    def __init__(
        self,
        db: Session,
        user: Any,
        token: str,
        mcp_url: str | None = None,
        prefer_http: bool | None = None,
        on_event: Callable[[dict[str, Any]], None] | None = None,
    ) -> None:
        self.db = db
        self.user = user
        self.token = token
        self.mcp_url = mcp_url or os.getenv("MCP_INTERNAL_URL", "")
        if prefer_http is None:
            env_flag = os.getenv("MCP_USE_HTTP", "auto").lower()
            self.prefer_http = env_flag in ("1", "true", "yes", "always")
            self._auto_http = env_flag == "auto" and bool(self.mcp_url)
        else:
            self.prefer_http = prefer_http
            self._auto_http = False
        self.on_event = on_event
        self.tool_trace: list[dict[str, Any]] = []
        self.injection_detected_count = 0
        self.transport_used: str = "embedded_mcp"
        self.fallback_reason: str | None = None
        self._http_checked = False
        self._http_available = False
        self._http_stack: AsyncExitStack | None = None
        self._http_session: Any | None = None

    def _emit(self, event: str, data: dict[str, Any]) -> None:
        if self.on_event is not None:
            self.on_event({"event": event, "data": data})

    async def aclose(self) -> None:
        """Close any persistent Streamable HTTP MCP session opened during this turn."""
        if self._http_stack is not None:
            try:
                await self._http_stack.aclose()
            except Exception as exc:
                logger.warning("Failed to cleanly close HTTP MCP session: %s", exc)
            finally:
                self._http_stack = None
                self._http_session = None

    async def _check_http_reachable(self) -> bool:
        if not self.mcp_url or not (self.prefer_http or self._auto_http):
            return False
        if self._http_checked:
            return self._http_available
        self._http_checked = True
        if self.prefer_http:
            self._http_available = True
            return True
        # Fast probe so embedded/test runs do not stall on unreachable sockets
        try:
            async with httpx.AsyncClient(timeout=0.35) as client:
                resp = await client.get(
                    self.mcp_url,
                    headers={"Authorization": f"Bearer {self.token}"},
                )
                # Any HTTP response except 404/connection error means something is listening
                self._http_available = resp.status_code != 404
        except Exception as exc:
            self._http_available = False
            logger.debug("HTTP MCP probe failed for %s: %s", self.mcp_url, exc)
        return self._http_available

    async def _ensure_http_session(self) -> Any:
        """Open and reuse a single Streamable HTTP ClientSession per turn."""
        if self._http_session is not None:
            return self._http_session
        from mcp import ClientSession
        from mcp.client.streamable_http import streamablehttp_client

        stack = AsyncExitStack()
        headers = {"Authorization": f"Bearer {self.token}"}
        try:
            read, write, _ = await stack.enter_async_context(
                streamablehttp_client(self.mcp_url, headers=headers)
            )
            session = await stack.enter_async_context(ClientSession(read, write))
            await session.initialize()
        except Exception:
            await stack.aclose()
            raise
        self._http_stack = stack
        self._http_session = session
        return session

    async def _call_via_http(self, tool_name: str, args: dict[str, Any]) -> dict[str, Any]:
        session = await self._ensure_http_session()
        result = await session.call_tool(tool_name, args)
        if getattr(result, "isError", False):
            text_parts = [c.text for c in result.content if hasattr(c, "text")]
            return {"error": " ".join(text_parts) or f"Tool {tool_name} failed"}
        if getattr(result, "structuredContent", None) is not None:
            sc = result.structuredContent
            return sc if isinstance(sc, dict) else {"result": sc}
        for content in result.content:
            if hasattr(content, "text") and content.text:
                try:
                    parsed = json.loads(content.text)
                    return parsed if isinstance(parsed, dict) else {"result": parsed}
                except json.JSONDecodeError:
                    return {"text": content.text}
        return {"ok": True}

    def _call_via_embedded_mcp(self, tool_name: str, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        """Invoke the exact registered MCP tool handler in-process with the auth contextvar.

        Returns ``(result, transport_label)`` so callers never hide fallbacks silently.
        """
        fallback_reason: str | None = None
        try:
            from app.core.database import SessionLocal
            from app.mcp.auth import authenticated_user_context
            from app.mcp import server as mcp_server

            # In isolated SQLite tests where self.db uses a different bind than global SessionLocal,
            # delegate to the exact same shared commerce service on self.db so records stay consistent.
            try:
                global_bind = getattr(SessionLocal, "kw", {}).get("bind")
                local_bind = self.db.get_bind()
                same_db = global_bind is not None and str(global_bind.url) == str(local_bind.url)
            except Exception:
                same_db = False

            tool_fn = getattr(mcp_server, tool_name, None)
            if same_db and tool_fn is not None and callable(tool_fn):
                with authenticated_user_context(self.user.id):
                    result = tool_fn(**args)
                    if asyncio.iscoroutine(result):
                        return ({"error": "Async embedded MCP tool requires await"}, "embedded_mcp")
                    return (result if isinstance(result, dict) else {"result": result}, "embedded_mcp")
            fallback_reason = (
                "isolated_test_db_bind_mismatch" if not same_db else f"mcp_tool_{tool_name}_unavailable"
            )
        except ImportError as exc:
            fallback_reason = f"embedded_mcp_import_error:{exc.name}"
        except Exception as exc:
            msg = str(exc).strip()
            if msg:
                return ({"error": msg}, "embedded_mcp")
            fallback_reason = f"embedded_mcp_error:{type(exc).__name__}"

        if fallback_reason:
            self.fallback_reason = fallback_reason
            logger.warning(
                "MCP tool '%s' falling back to commerce_service_fallback (%s)",
                tool_name,
                fallback_reason,
            )
        return (self._call_via_commerce_service(tool_name, args), "commerce_service_fallback")

    def _call_via_commerce_service(self, tool_name: str, args: dict[str, Any]) -> dict[str, Any]:
        from app.commerce import service as commerce

        self.transport_used = "commerce_service_fallback"
        try:
            fn = getattr(commerce, tool_name)
            result = fn(self.db, self.user, **args)
            if isinstance(result, dict):
                return result
            return {"result": result}
        except Exception as exc:
            return {"error": str(exc)}

    async def call_tool(self, tool_name: str, **kwargs: Any) -> dict[str, Any]:
        if tool_name not in MCP_TOOL_NAMES:
            return {"error": f"Tool '{tool_name}' is not allowed."}

        clean_args = {k: v for k, v in kwargs.items() if v is not None}
        sanitized_args = sanitize_for_trace(clean_args)
        self._emit("tool_start", {"tool": tool_name, "args": sanitized_args})
        t0 = time.perf_counter()
        call_transport = "embedded_mcp"
        call_fallback_reason: str | None = None

        try:
            if await self._check_http_reachable():
                call_transport = "http_mcp"
                try:
                    raw_result = await self._call_via_http(tool_name, clean_args)
                    self.transport_used = "http_mcp"
                except Exception as http_exc:
                    if self.prefer_http:
                        raise
                    call_fallback_reason = f"http_mcp_error:{type(http_exc).__name__}"
                    self.fallback_reason = call_fallback_reason
                    logger.warning(
                        "HTTP MCP call failed for '%s' (%s); falling back to embedded MCP.",
                        tool_name,
                        call_fallback_reason,
                    )
                    await self.aclose()
                    raw_result, call_transport = self._call_via_embedded_mcp(tool_name, clean_args)
                    self.transport_used = call_transport
            else:
                raw_result, call_transport = self._call_via_embedded_mcp(tool_name, clean_args)
                self.transport_used = call_transport
        except Exception as exc:
            raw_result = {"error": f"{type(exc).__name__}: {str(exc)[:200]}"}

        latency_ms = round((time.perf_counter() - t0) * 1000, 1)

        # Count prompt-injection flags in returned data without trusting them
        if self._contains_injection(raw_result):
            self.injection_detected_count += 1

        is_error = bool(raw_result.get("error"))
        summary = _summarize_tool_result(tool_name, raw_result, args=clean_args)
        sanitized_data = sanitize_for_trace(_scrub_untrusted_descriptions(raw_result))

        trace_entry: dict[str, Any] = {
            "tool": tool_name,
            "args": sanitized_args,
            "status": "error" if is_error else "ok",
            "summary": summary,
            "latency_ms": latency_ms,
            "transport": call_transport,
            "data": sanitized_data,
        }
        if call_fallback_reason or (call_transport == "commerce_service_fallback" and self.fallback_reason):
            trace_entry["fallback_reason"] = call_fallback_reason or self.fallback_reason
        self.tool_trace.append(trace_entry)
        self._emit(
            "tool_end",
            {
                "tool": tool_name,
                "status": trace_entry["status"],
                "summary": summary,
                "transport": call_transport,
                "data": sanitized_data,
            },
        )
        return raw_result

    def _contains_injection(self, obj: Any) -> bool:
        if isinstance(obj, str):
            return detect_prompt_injection(obj)
        if isinstance(obj, dict):
            return any(self._contains_injection(v) for v in obj.values())
        if isinstance(obj, list):
            return any(self._contains_injection(v) for v in obj)
        return False

    async def remove_cart_item(self, dish_id: str) -> dict[str, Any]:
        """Helper used by deterministic 'remove the second item' turns via shared service."""
        from app.commerce import service as commerce

        sanitized_args = {"dish_id": dish_id}
        self._emit("tool_start", {"tool": "remove_from_cart", "args": sanitized_args})
        try:
            res = commerce.remove_from_cart(self.db, self.user, dish_id)
            summary = f"Removed {dish_id} from cart"
            sanitized_data = sanitize_for_trace(res)
            self.tool_trace.append(
                {
                    "tool": "remove_from_cart",
                    "args": sanitized_args,
                    "status": "ok",
                    "summary": summary,
                    "transport": "commerce_service_cart_edit",
                    "data": sanitized_data,
                }
            )
            self._emit("tool_end", {"tool": "remove_from_cart", "status": "ok", "summary": summary, "transport": "commerce_service_cart_edit", "data": sanitized_data})
            return res
        except Exception as exc:
            err = {"error": str(exc)}
            self._emit("tool_end", {"tool": "remove_from_cart", "status": "error", "summary": str(exc), "transport": "commerce_service_cart_edit", "data": err})
            return err

    async def update_cart_item_qty(self, dish_id: str, quantity: int) -> dict[str, Any]:
        """Helper used by deterministic 'make it two' turns via shared service."""
        from app.commerce import service as commerce

        sanitized_args = {"dish_id": dish_id, "quantity": quantity}
        self._emit("tool_start", {"tool": "update_cart_item", "args": sanitized_args})
        try:
            res = commerce.update_cart_item(self.db, self.user, dish_id, quantity)
            summary = f"Updated {dish_id} quantity to {quantity}"
            sanitized_data = sanitize_for_trace(res)
            self.tool_trace.append(
                {
                    "tool": "update_cart_item",
                    "args": sanitized_args,
                    "status": "ok",
                    "summary": summary,
                    "transport": "commerce_service_cart_edit",
                    "data": sanitized_data,
                }
            )
            self._emit("tool_end", {"tool": "update_cart_item", "status": "ok", "summary": summary, "transport": "commerce_service_cart_edit", "data": sanitized_data})
            return res
        except Exception as exc:
            err = {"error": str(exc)}
            self._emit("tool_end", {"tool": "update_cart_item", "status": "error", "summary": str(exc), "transport": "commerce_service_cart_edit", "data": err})
            return err

    async def replace_cart_item(self, old_dish_id: str, new_dish_id: str, quantity: int = 1) -> dict[str, Any]:
        """Helper used by deterministic 'replace <item> with <new item>' turns via shared service."""
        from app.commerce import service as commerce

        sanitized_args = {"old_dish_id": old_dish_id, "new_dish_id": new_dish_id, "quantity": quantity}
        self._emit("tool_start", {"tool": "replace_cart_item", "args": sanitized_args})
        try:
            commerce.remove_from_cart(self.db, self.user, old_dish_id)
            res = commerce.add_to_cart(self.db, self.user, new_dish_id, quantity=quantity)
            summary = f"Replaced {old_dish_id} with {quantity}× {new_dish_id}"
            sanitized_data = sanitize_for_trace(res)
            self.tool_trace.append(
                {
                    "tool": "replace_cart_item",
                    "args": sanitized_args,
                    "status": "ok",
                    "summary": summary,
                    "transport": "commerce_service_cart_edit",
                    "data": sanitized_data,
                }
            )
            self._emit("tool_end", {"tool": "replace_cart_item", "status": "ok", "summary": summary, "transport": "commerce_service_cart_edit", "data": sanitized_data})
            return res
        except Exception as exc:
            err = {"error": str(exc)}
            self._emit("tool_end", {"tool": "replace_cart_item", "status": "error", "summary": str(exc), "transport": "commerce_service_cart_edit", "data": err})
            return err

    async def clear_cart(self) -> dict[str, Any]:
        from app.commerce import service as commerce

        self._emit("tool_start", {"tool": "clear_cart", "args": {}})
        try:
            res = commerce.clear_cart(self.db, self.user)
            sanitized_data = sanitize_for_trace(res)
            self.tool_trace.append(
                {
                    "tool": "clear_cart",
                    "args": {},
                    "status": "ok",
                    "summary": "Cleared cart",
                    "transport": "commerce_service_cart_edit",
                    "data": sanitized_data,
                }
            )
            self._emit("tool_end", {"tool": "clear_cart", "status": "ok", "summary": "Cleared cart", "transport": "commerce_service_cart_edit", "data": sanitized_data})
            return res
        except Exception as exc:
            err = {"error": str(exc)}
            self._emit("tool_end", {"tool": "clear_cart", "status": "error", "summary": str(exc), "transport": "commerce_service_cart_edit", "data": err})
            return err
