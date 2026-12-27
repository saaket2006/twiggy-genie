"""Lightweight pure-Python in-memory sliding-window rate limiter.

Configurable via ``settings.RATE_LIMIT_ENABLED``.
Default limits (requests per 60s window):
  - auth       : 20 / min / IP
  - eval_token : 10 / min / IP
  - chat       : 30 / min / user or IP
  - mcp        : 120 / min / IP

Returns HTTP 429 Too Many Requests with a ``Retry-After`` header.
Zero external dependencies.
"""

from __future__ import annotations

import math
import threading
import time
from collections import deque
from typing import Callable

from fastapi import HTTPException, Request, status
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse, Response

from app.core.config import get_settings

RATE_LIMIT_POLICIES: dict[str, tuple[int, int]] = {
    "auth": (20, 60),
    "eval_token": (10, 60),
    "chat": (30, 60),
    "mcp": (120, 60),
}


class RateLimiter:
    """Thread-safe in-memory sliding-window rate limiter."""

    def __init__(self, *, max_keys: int = 10000) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[str, deque[float]] = {}
        self._max_keys = max_keys
        self._last_prune = time.monotonic()

    def _prune_stale(self, now: float, max_window: float) -> None:
        cutoff = now - max_window
        stale_keys = [
            key for key, timestamps in self._buckets.items()
            if not timestamps or timestamps[-1] <= cutoff
        ]
        for key in stale_keys:
            self._buckets.pop(key, None)
        self._last_prune = now

    def check(self, key: str, limit: int, window_seconds: int) -> tuple[bool, int]:
        """Check and record a request for ``key``.

        Returns ``(allowed, retry_after_seconds)``.
        """
        if not get_settings().RATE_LIMIT_ENABLED:
            return True, 0

        now = time.monotonic()
        cutoff = now - window_seconds

        with self._lock:
            if len(self._buckets) > self._max_keys or (now - self._last_prune) > 120.0:
                self._prune_stale(now, max(window_seconds, 60.0))

            bucket = self._buckets.get(key)
            if bucket is None:
                bucket = deque()
                self._buckets[key] = bucket

            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= limit:
                oldest = bucket[0]
                retry_after = max(1, int(math.ceil(window_seconds - (now - oldest))))
                return False, retry_after

            bucket.append(now)
            return True, 0

    def reset(self) -> None:
        """Clear all tracked buckets (useful in tests)."""
        with self._lock:
            self._buckets.clear()


default_rate_limiter = RateLimiter()


def get_client_ip(request: Request) -> str:
    """Extract client IP address safely without blindly trusting spoofed headers."""
    client_host = request.client.host if (request.client and request.client.host) else "unknown"
    trusted_raw = getattr(get_settings(), "TRUSTED_PROXY_IPS", "") or ""
    trusted_proxies = {ip.strip() for ip in trusted_raw.split(",") if ip.strip()}
    if client_host in trusted_proxies:
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            first = forwarded.split(",", 1)[0].strip()
            if first:
                return first
    return client_host


def _resolve_chat_subject(request: Request) -> str:
    """Key chat buckets by verified JWT ``sub``; fall back to client IP for invalid tokens."""
    auth_header = request.headers.get("authorization", "")
    if auth_header.lower().startswith("bearer "):
        token_part = auth_header[7:].strip()
        if token_part:
            try:
                from app.core.security import decode_access_token

                payload = decode_access_token(token_part)
                sub = payload.get("sub")
                if sub:
                    return f"user:{sub}"
            except Exception:
                pass
    return get_client_ip(request)


def _make_dependency(bucket_name: str, *, prefer_user: bool = False) -> Callable[[Request], None]:
    limit, window = RATE_LIMIT_POLICIES[bucket_name]

    def _dependency(request: Request) -> None:
        if not get_settings().RATE_LIMIT_ENABLED:
            return
        subject = _resolve_chat_subject(request) if prefer_user else get_client_ip(request)
        key = f"{bucket_name}:{subject}"
        allowed, retry_after = default_rate_limiter.check(key, limit, window)
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded. Please try again later.",
                headers={"Retry-After": str(retry_after)},
            )

    return _dependency


rate_limit_auth = _make_dependency("auth")
rate_limit_eval_token = _make_dependency("eval_token")
rate_limit_chat = _make_dependency("chat", prefer_user=True)
rate_limit_mcp = _make_dependency("mcp")


def _classify_path(path: str) -> tuple[str, int, int] | None:
    if path.startswith("/api/eval/token"):
        limit, window = RATE_LIMIT_POLICIES["eval_token"]
        return "eval_token", limit, window
    if path.startswith("/api/auth/"):
        limit, window = RATE_LIMIT_POLICIES["auth"]
        return "auth", limit, window
    if path.startswith("/api/chat"):
        limit, window = RATE_LIMIT_POLICIES["chat"]
        return "chat", limit, window
    if path.startswith("/mcp"):
        limit, window = RATE_LIMIT_POLICIES["mcp"]
        return "mcp", limit, window
    return None


def create_rate_limit_middleware(
    limiter: RateLimiter | None = None,
) -> type[BaseHTTPMiddleware]:
    """Return a Starlette middleware class enforcing sliding-window rate limits."""
    active_limiter = limiter or default_rate_limiter

    class SlidingWindowRateLimitMiddleware(BaseHTTPMiddleware):
        async def dispatch(self, request: Request, call_next) -> Response:
            if not get_settings().RATE_LIMIT_ENABLED:
                return await call_next(request)

            policy = _classify_path(request.url.path)
            if policy is None:
                return await call_next(request)

            bucket_name, limit, window = policy
            subject = _resolve_chat_subject(request) if bucket_name == "chat" else get_client_ip(request)

            key = f"{bucket_name}:{subject}"
            allowed, retry_after = active_limiter.check(key, limit, window)
            if not allowed:
                return JSONResponse(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    content={
                        "detail": "Rate limit exceeded. Please try again later.",
                        "retry_after": retry_after,
                    },
                    headers={"Retry-After": str(retry_after)},
                )
            return await call_next(request)

    return SlidingWindowRateLimitMiddleware
