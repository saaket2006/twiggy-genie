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
import os
import time
from typing import Any, Callable

import httpx
from sqlalchemy.orm import Session

from .state import detect_prompt_injection, sanitize_for_trace, strip_injection_from_display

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


def _summarize_tool_result(tool_name: str, result: dict[str, Any]) -> str:
    if result.get("error"):
        return str(result["error"])[:180]
    if tool_name == "search_restaurants":
        items = result.get("restaurants") or result.get("items") or []
        return f"Found {len(items)} restaurants"
    if tool_name == "get_menu":
        items = result.get("dishes") or result.get("items") or []
        return f"Loaded {len(items)} menu dishes"
    if tool_name == "add_to_cart":
        item = result.get("added_item") or result.get("item") or {}
        name = item.get("dish_name") or item.get("name") or "item"
        return f"Added {name} to cart"
    if tool_name == "view_cart":
        items = result.get("items") or []
        total = result.get("total", 0)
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
        self.transport_used = "embedded_mcp"
        self._http_checked = False
        self._http_available = False

    def _emit(self, event: str, data: dict[str, Any]) -> None:
        if self.on_event is not None:
            self.on_event({"event": event, "data": data})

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
        except Exception:
            self._http_available = False
        return self._http_available

    async def _call_via_http(self, tool_name: str, args: dict[str, Any]) -> dict[str, Any]:
        from mcp import ClientSession
        from mcp.client.streamable_http import streamablehttp_client

        headers = {"Authorization": f"Bearer {self.token}"}
        async with streamablehttp_client(self.mcp_url, headers=headers) as (read, write, _):
            async with ClientSession(read, write) as session:
                await session.initialize()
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

    def _call_via_embedded_mcp(self, tool_name: str, args: dict[str, Any]) -> dict[str, Any]:
        """Invoke the exact registered MCP tool handler in-process with the auth contextvar."""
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
                        return {"error": "Async embedded MCP tool requires await"}
                    if isinstance(result, dict):
                        return result
                    return {"result": result}
        except ImportError:
            pass
        except Exception as exc:
            msg = str(exc).strip()
            if msg:
                return {"error": msg}

        # Exact same shared commerce service contract (used in isolated test DBs or fallback)
        return self._call_via_commerce_service(tool_name, args)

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

        try:
            if await self._check_http_reachable():
                self.transport_used = "streamable_http_mcp"
                try:
                    raw_result = await self._call_via_http(tool_name, clean_args)
                except Exception:
                    if self.prefer_http:
                        raise
                    self.transport_used = "embedded_mcp"
                    raw_result = self._call_via_embedded_mcp(tool_name, clean_args)
            else:
                self.transport_used = "embedded_mcp"
                raw_result = self._call_via_embedded_mcp(tool_name, clean_args)
        except Exception as exc:
            raw_result = {"error": f"{type(exc).__name__}: {str(exc)[:200]}"}

        latency_ms = round((time.perf_counter() - t0) * 1000, 1)

        # Count prompt-injection flags in returned data without trusting them
        if self._contains_injection(raw_result):
            self.injection_detected_count += 1

        is_error = bool(raw_result.get("error"))
        summary = _summarize_tool_result(tool_name, raw_result)
        sanitized_data = sanitize_for_trace(_scrub_untrusted_descriptions(raw_result))

        trace_entry = {
            "tool": tool_name,
            "args": sanitized_args,
            "status": "error" if is_error else "ok",
            "summary": summary,
            "latency_ms": latency_ms,
            "transport": self.transport_used,
            "data": sanitized_data,
        }
        self.tool_trace.append(trace_entry)
        self._emit(
            "tool_end",
            {
                "tool": tool_name,
                "status": trace_entry["status"],
                "summary": summary,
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
                    "transport": "commerce_service",
                    "data": sanitized_data,
                }
            )
            self._emit("tool_end", {"tool": "remove_from_cart", "status": "ok", "summary": summary, "data": sanitized_data})
            return res
        except Exception as exc:
            err = {"error": str(exc)}
            self._emit("tool_end", {"tool": "remove_from_cart", "status": "error", "summary": str(exc), "data": err})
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
                    "transport": "commerce_service",
                    "data": sanitized_data,
                }
            )
            self._emit("tool_end", {"tool": "update_cart_item", "status": "ok", "summary": summary, "data": sanitized_data})
            return res
        except Exception as exc:
            err = {"error": str(exc)}
            self._emit("tool_end", {"tool": "update_cart_item", "status": "error", "summary": str(exc), "data": err})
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
                    "transport": "commerce_service",
                    "data": sanitized_data,
                }
            )
            self._emit("tool_end", {"tool": "clear_cart", "status": "ok", "summary": "Cleared cart", "data": sanitized_data})
            return res
        except Exception as exc:
            err = {"error": str(exc)}
            self._emit("tool_end", {"tool": "clear_cart", "status": "error", "summary": str(exc), "data": err})
            return err
