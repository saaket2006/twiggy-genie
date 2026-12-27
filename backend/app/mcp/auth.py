"""Bearer token authentication middleware and user context helpers for MCP."""

from __future__ import annotations

import json
from collections.abc import Iterable
from contextlib import contextmanager
from contextvars import ContextVar, Token
from typing import Any, Iterator

import anyio
from sqlalchemy.orm import Session
from starlette.types import ASGIApp, Receive, Scope, Send

from app.core.database import SessionLocal
from app.core.security import decode_access_token
from app.models import User

# Scoped per-request authenticated user ID; never accepted as an MCP tool parameter.
_current_user_id: ContextVar[str | None] = ContextVar(
    "twiggy_mcp_current_user_id",
    default=None,
)


def get_current_user_id() -> str:
    """Return the authenticated user ID for the current MCP request context."""
    user_id = _current_user_id.get()
    if not user_id:
        raise PermissionError(
            "Authentication required: missing authenticated user context."
        )
    return user_id


def set_current_user_id(user_id: str) -> Token[str | None]:
    """Bind the authenticated user ID to the current execution context."""
    return _current_user_id.set(user_id)


def reset_current_user_id(token: Token[str | None]) -> None:
    """Restore the previous user ID context token."""
    _current_user_id.reset(token)


@contextmanager
def authenticated_user_context(user_id: str) -> Iterator[None]:
    """Context manager scoping an authenticated user ID for in-process MCP calls."""
    token = set_current_user_id(user_id)
    try:
        yield
    finally:
        reset_current_user_id(token)


def load_authenticated_user(db: Session) -> User:
    """Load the authenticated User from the database using the request context."""
    user_id = get_current_user_id()
    user = db.get(User, user_id)
    if user is None:
        raise PermissionError("Authenticated user account was not found.")
    return user


def extract_bearer_token(headers: Iterable[tuple[bytes, bytes]]) -> str | None:
    """Extract bearer token from raw ASGI headers without logging or exposing it."""
    auth_value: str | None = None
    for key, value in headers:
        if key.lower() == b"authorization":
            auth_value = value.decode("latin-1").strip()
            break
    if not auth_value:
        return None
    parts = auth_value.split(None, 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    token = parts[1].strip()
    return token or None


def authenticate_bearer_token(token: str) -> User:
    """Verify a JWT access token and load the corresponding User from the DB."""
    try:
        payload: Any = decode_access_token(token)
    except Exception as exc:
        raise PermissionError("Invalid or expired bearer token.") from exc

    user_id: str | None = None
    if isinstance(payload, dict):
        raw_sub = payload.get("sub")
        if isinstance(raw_sub, str) and raw_sub.strip():
            user_id = raw_sub.strip()
    elif isinstance(payload, str) and payload.strip():
        user_id = payload.strip()

    if not user_id:
        raise PermissionError("Token is missing a valid subject claim.")

    db = SessionLocal()
    try:
        user = db.get(User, user_id)
        if user is None:
            raise PermissionError("Authenticated user account does not exist.")
        db.expunge(user)
        return user
    finally:
        db.close()


async def _send_unauthorized(
    send: Send,
    *,
    error: str,
    detail: str,
) -> None:
    """Send an HTTP 401 JSON response with WWW-Authenticate: Bearer header."""
    body = json.dumps({"error": error, "detail": detail}).encode("utf-8")
    www_auth = f'Bearer realm="twiggy-genie-mcp", error="{error}"'
    await send(
        {
            "type": "http.response.start",
            "status": 401,
            "headers": [
                (b"content-type", b"application/json"),
                (b"content-length", str(len(body)).encode("ascii")),
                (b"www-authenticate", www_auth.encode("latin-1")),
                (b"cache-control", b"no-store"),
            ],
        }
    )
    await send(
        {
            "type": "http.response.body",
            "body": body,
            "more_body": False,
        }
    )


class MCPBearerAuthMiddleware:
    """Pure ASGI middleware enforcing Bearer JWT auth on every /mcp HTTP request."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        token = extract_bearer_token(scope.get("headers", ()))
        if not token:
            await _send_unauthorized(
                send,
                error="invalid_request",
                detail="Missing or malformed Authorization: Bearer <token> header.",
            )
            return

        try:
            user = await anyio.to_thread.run_sync(authenticate_bearer_token, token)
        except PermissionError as exc:
            await _send_unauthorized(
                send,
                error="invalid_token",
                detail=str(exc),
            )
            return

        state = scope.setdefault("state", {})
        state["user_id"] = user.id

        ctx_token = set_current_user_id(user.id)
        try:
            await self.app(scope, receive, send)
        finally:
            reset_current_user_id(ctx_token)
