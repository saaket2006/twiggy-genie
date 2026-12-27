"""SSE streaming entrypoint for Twiggy Genie (`stream_chat`).

Persists conversation messages in the `Conversation` SQLAlchemy table when available,
streams live SSE events (`status`, `tool_start`, `tool_end`, `preview`, `token`, `done`, `error`),
and never leaks bearer tokens, secrets, or raw stack traces.
"""

from __future__ import annotations

import asyncio
import datetime as dt
import logging
import re
import uuid
from typing import Any, AsyncIterator

from sqlalchemy.orm import Session

from .graph import build_genie_graph
from .mcp_client import TwiggyMCPClient
from .state import sanitize_for_trace

logger = logging.getLogger(__name__)

_SENTINEL = object()


def _load_or_create_conversation(
    db: Session,
    user: Any,
    conversation_id: str | None,
    first_message: str,
) -> tuple[str, list[dict[str, Any]], Any | None]:
    """Load or create a Conversation DB record if the model is available.

    If a caller supplies a `conversation_id` that belongs to another user,
    generate a fresh UUID before insert instead of hitting IntegrityError.
    """
    try:
        from app.models import Conversation
    except ImportError:
        return (conversation_id or f"conv_{uuid.uuid4().hex[:12]}", [], None)

    conv = None
    if conversation_id:
        existing = db.query(Conversation).filter(Conversation.id == conversation_id).first()
        if existing is not None:
            if existing.user_id == user.id:
                conv = existing
            else:
                logger.warning(
                    "Cross-user conversation_id collision detected; issuing new conversation ID."
                )
                conversation_id = None
    if conv is None:
        cid = conversation_id or f"conv_{uuid.uuid4().hex[:12]}"
        title = (first_message or "Genie Chat").strip()[:48]
        conv = Conversation(
            id=cid,
            user_id=user.id,
            title=title or "Genie Chat",
            messages_json=[],
        )
        db.add(conv)
        db.commit()
        db.refresh(conv)
    messages = list(conv.messages_json or [])
    return (conv.id, messages, conv)


def _save_conversation(
    db: Session,
    conv: Any | None,
    messages: list[dict[str, Any]],
) -> None:
    if conv is None:
        return
    try:
        conv.messages_json = messages[-40:]
        if hasattr(conv, "updated_at"):
            conv.updated_at = dt.datetime.now(dt.timezone.utc)
        db.add(conv)
        db.commit()
    except Exception:
        db.rollback()


def _get_active_confirmation(db: Session, user: Any) -> tuple[str | None, bool]:
    """Return latest unconsumed/uninvalidated/unexpired OrderConfirmation for user."""
    try:
        from app.models import OrderConfirmation

        now = dt.datetime.now(dt.timezone.utc)
        row = (
            db.query(OrderConfirmation)
            .filter(
                OrderConfirmation.user_id == user.id,
                OrderConfirmation.consumed_at.is_(None),
                OrderConfirmation.invalidated_at.is_(None),
            )
            .order_by(OrderConfirmation.created_at.desc())
            .first()
        )
        if not row:
            return (None, False)
        exp = row.expires_at
        if exp is not None:
            if exp.tzinfo is None:
                exp = exp.replace(tzinfo=dt.timezone.utc)
            if exp <= now:
                return (None, False)
        return (row.id, bool(getattr(row, "requires_budget_escalation", False)))
    except Exception:
        return (None, False)


def _get_last_order_id(db: Session, user: Any) -> str | None:
    try:
        from app.models import Order

        row = (
            db.query(Order)
            .filter(Order.user_id == user.id)
            .order_by(Order.created_at.desc())
            .first()
        )
        return row.id if row else None
    except Exception:
        return None


def _get_cart_snapshot(db: Session, user: Any) -> dict[str, Any]:
    try:
        from app.commerce import service as commerce

        return commerce.view_cart(db, user)
    except Exception:
        return {"items": [], "subtotal": 0, "delivery_fee": 0, "total": 0}


def _chunk_text(text: str, chunk_size: int = 28) -> list[str]:
    if not text:
        return []
    tokens = re.findall(r"\S+\s*|\n+", text)
    chunks: list[str] = []
    buf = ""
    for tok in tokens:
        if len(buf) + len(tok) > chunk_size and buf:
            chunks.append(buf)
            buf = tok
        else:
            buf += tok
    if buf:
        chunks.append(buf)
    return chunks


async def stream_chat(
    db: Session,
    user: Any,
    token: str,
    message: str,
    conversation_id: str | None = None,
) -> AsyncIterator[dict[str, Any]]:
    """Run one turn of Genie and yield live structured SSE event dicts.

    Uses an asyncio.Queue + background task so `status`, `tool_start`, `tool_end`,
    and `preview` events flush immediately as execution progresses.
    """
    client: TwiggyMCPClient | None = None
    graph_task: asyncio.Task[dict[str, Any]] | None = None
    try:
        conv_id, history, conv_row = _load_or_create_conversation(db, user, conversation_id, message)
        active_cid, needs_override = _get_active_confirmation(db, user)
        last_order_id = _get_last_order_id(db, user)
        initial_cart = _get_cart_snapshot(db, user)

        event_queue: asyncio.Queue[Any] = asyncio.Queue()

        def emit(event_dict: dict[str, Any]) -> None:
            event_queue.put_nowait(event_dict)

        client = TwiggyMCPClient(
            db=db,
            user=user,
            token=token,
            on_event=emit,
        )
        graph = build_genie_graph(
            client,
            emit=lambda ev, data=None: emit(ev if isinstance(ev, dict) else {"event": ev, "data": data or {}}),
        )

        user_profile = {
            "id": getattr(user, "id", ""),
            "name": getattr(user, "name", ""),
            "city": getattr(user, "city", "Bengaluru"),
            "diet": getattr(user, "diet", "veg"),
            "allergens": list(getattr(user, "allergens", None) or []),
            "default_budget": getattr(user, "default_budget", 500),
            "delivery_address": getattr(user, "delivery_address", ""),
        }

        initial_state: dict[str, Any] = {
            "user_message": message,
            "conversation_id": conv_id,
            "history": history,
            "user_profile": user_profile,
            "active_confirmation_id": active_cid,
            "active_confirmation_requires_budget_override": needs_override,
            "last_order_id": last_order_id,
            "latest_cart": initial_cart,
            "latest_preview": None,
            "guardrail_flags": {},
        }

        async def _run_graph() -> dict[str, Any]:
            try:
                return await graph.ainvoke(initial_state)
            finally:
                event_queue.put_nowait(_SENTINEL)

        graph_task = asyncio.create_task(_run_graph())

        # Stream events LIVE as execution progresses
        while True:
            item = await event_queue.get()
            if item is _SENTINEL:
                break
            ev_name = item["event"]
            ev_data = item["data"]
            sanitized = (
                sanitize_for_trace(ev_data, max_str=500, max_items=25)
                if ev_name == "preview"
                else sanitize_for_trace(ev_data)
            )
            yield {"event": ev_name, "data": sanitized}

        result = await graph_task

        reply = str(result.get("reply") or "")
        for chunk in _chunk_text(reply):
            yield {"event": "token", "data": {"text": chunk}}
            await asyncio.sleep(0)

        def _safe_trace(trace_list: list[dict[str, Any]]) -> list[dict[str, Any]]:
            return [sanitize_for_trace(entry, max_str=240, max_items=8) for entry in trace_list]

        final_cart = result.get("latest_cart") or _get_cart_snapshot(db, user)
        mode = result.get("mode") or "deterministic_fallback"
        now_iso = dt.datetime.now(dt.timezone.utc).isoformat()
        history.append({"role": "user", "content": message, "timestamp": now_iso})
        history.append(
            {
                "role": "assistant",
                "content": reply,
                "mode": mode,
                "tool_trace": _safe_trace(client.tool_trace),
                "timestamp": now_iso,
            }
        )
        _save_conversation(db, conv_row, history)

        yield {
            "event": "done",
            "data": {
                "conversation_id": conv_id,
                "reply": reply,
                "cart": sanitize_for_trace(final_cart, max_str=300, max_items=30),
                "mode": mode,
                "provider": result.get("provider"),
                "model": result.get("llm_model"),
                "llm_model": result.get("llm_model"),
                "fallback_reason": result.get("fallback_reason") or client.fallback_reason,
                "prompt_tokens": result.get("prompt_tokens", 0),
                "completion_tokens": result.get("completion_tokens", 0),
                "estimated_cost_usd": result.get("estimated_cost_usd"),
                "tool_trace": _safe_trace(client.tool_trace),
                "transport": client.transport_used,
                "guardrail_flags": result.get("guardrail_flags") or {},
            },
        }
    except asyncio.CancelledError:
        if graph_task is not None and not graph_task.done():
            graph_task.cancel()
            try:
                await graph_task
            except (asyncio.CancelledError, Exception):
                pass
        try:
            db.rollback()
        except Exception:
            pass
        raise
    except Exception:
        logger.exception("Unhandled error inside Genie stream_chat")
        try:
            db.rollback()
        except Exception:
            pass
        # Never leak stack traces or tokens over SSE
        yield {
            "event": "error",
            "data": {"message": "Genie encountered an internal error while processing your request."},
        }
    finally:
        if graph_task is not None and not graph_task.done():
            graph_task.cancel()
            try:
                await graph_task
            except (asyncio.CancelledError, Exception):
                pass
        if client is not None:
            await client.aclose()
