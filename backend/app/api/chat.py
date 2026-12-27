"""SSE streaming chat route and conversation history listing."""

from __future__ import annotations

import asyncio
import json
import logging
from typing import AsyncIterator

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_bearer_token, get_current_user
from app.commerce.simulator import ensure_utc
from app.core.database import get_db
from app.models import Conversation, User
from app.schemas import ChatRequest

logger = logging.getLogger(__name__)
router = APIRouter(tags=["chat"])


def _format_sse(event: str, data: dict[str, object]) -> str:
    payload = json.dumps(data, ensure_ascii=False, default=str)
    return f"event: {event}\ndata: {payload}\n\n"


@router.post("/api/chat")
async def chat_sse(
    payload: ChatRequest,
    request: Request,
    token: str = Depends(get_bearer_token),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    # Validate conversation ownership before opening the SSE stream.
    if payload.conversation_id:
        existing_conv = db.execute(
            select(Conversation.id, Conversation.user_id).where(
                Conversation.id == payload.conversation_id
            )
        ).first()
        if existing_conv is not None and existing_conv.user_id != current_user.id:
            raise HTTPException(
                status_code=403,
                detail="You do not have access to this conversation.",
            )

    async def event_stream() -> AsyncIterator[str]:
        try:
            from app.agent.service import stream_chat
        except ImportError:
            yield _format_sse(
                "error",
                {"message": "Genie agent service is not available yet."},
            )
            return

        try:
            async for item in stream_chat(
                db=db,
                user=current_user,
                token=token,
                message=payload.message,
                conversation_id=payload.conversation_id,
            ):
                if await request.is_disconnected():
                    logger.info("Client disconnected during SSE chat stream.")
                    break
                event_name = str(item.get("event") or "message")
                event_data = item.get("data")
                if not isinstance(event_data, dict):
                    event_data = {"value": event_data}
                yield _format_sse(event_name, event_data)
        except asyncio.CancelledError:
            logger.info("SSE chat stream cancelled by client.")
            return
        except Exception as exc:
            logger.exception("Error while streaming Genie chat response: %s", exc)
            yield _format_sse(
                "error",
                {"message": "An unexpected error occurred while processing your request."},
            )

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/api/conversations")
def list_conversations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    conversations = (
        db.execute(
            select(Conversation)
            .where(Conversation.user_id == current_user.id)
            .order_by(Conversation.updated_at.desc())
        )
        .scalars()
        .all()
    )
    items = [
        {
            "id": conv.id,
            "title": conv.title,
            "messages": list(conv.messages_json or []),
            "message_count": len(conv.messages_json or []),
            "created_at": ensure_utc(conv.created_at).isoformat(),
            "updated_at": ensure_utc(conv.updated_at).isoformat(),
        }
        for conv in conversations
    ]
    return {"conversations": items, "count": len(items)}
