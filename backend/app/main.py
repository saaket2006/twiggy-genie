"""Twiggy Genie FastAPI application entrypoint."""

from __future__ import annotations

import logging
import re
import time
import uuid
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from app.api import auth, cart, chat, eval as eval_router, health, orders, profile, restaurants
from app.commerce.exceptions import CommerceError
from app.core.config import get_settings
from app.core.database import init_db

logging.basicConfig(
    level=logging.INFO,
    format='{"time":"%(asctime)s","level":"%(levelname)s","logger":"%(name)s","message":"%(message)s"}',
)
logger = logging.getLogger(__name__)

_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._-]{1,64}$")

_settings_boot = get_settings()
_is_prod_boot = _settings_boot.APP_ENV.lower() in {"prod", "production"}

try:
    from app.mcp.server import get_mcp_asgi_app, get_mcp_lifespan
except ImportError as exc:
    if _is_prod_boot:
        logger.error("MCP server module failed to import in production: %s", exc)
        raise
    logger.warning("MCP server module not available yet: %s", exc)
    get_mcp_asgi_app = None  # type: ignore[assignment]
    get_mcp_lifespan = None  # type: ignore[assignment]

try:
    from app.core.rate_limit import RateLimiter, create_rate_limit_middleware
except ImportError:
    RateLimiter = None  # type: ignore[assignment]
    create_rate_limit_middleware = None  # type: ignore[assignment]


class _MCPNoRedirectMiddleware:
    """Pure ASGI middleware forwarding `/mcp` directly without 307 redirects."""

    def __init__(self, app: ASGIApp, mcp_app: ASGIApp) -> None:
        self.app = app
        self.mcp_app = mcp_app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http" and scope.get("path") == "/mcp":
            rewritten = dict(scope)
            rewritten["root_path"] = scope.get("root_path", "") + "/mcp"
            rewritten["path"] = "/"
            rewritten["raw_path"] = b"/"
            await self.mcp_app(rewritten, receive, send)
            return
        await self.app(scope, receive, send)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    settings.validate_production_secrets()

    if settings.APP_ENV.lower() in {"prod", "production"}:
        # Ensure core agent module is importable in production.
        try:
            import app.agent.service  # noqa: F401
        except ImportError as exc:
            logger.error("Genie agent service failed to import in production: %s", exc)
            raise

    init_db()
    if get_mcp_lifespan is not None:
        async with get_mcp_lifespan():
            yield
    else:
        yield


def create_app() -> FastAPI:
    settings = get_settings()

    application = FastAPI(
        title=settings.APP_NAME,
        version="1.0.0",
        lifespan=lifespan,
    )

    if create_rate_limit_middleware is not None and RateLimiter is not None:
        # Use a dedicated limiter instance so route-level dependencies using default_rate_limiter do not double-count.
        application.add_middleware(create_rate_limit_middleware(RateLimiter()))

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "Accept", "X-Request-ID"],
        expose_headers=["X-Request-ID"],
    )

    @application.middleware("http")
    async def request_id_middleware(request: Request, call_next):
        incoming_id = request.headers.get("X-Request-ID", "").strip()
        request_id = (
            incoming_id
            if incoming_id and _REQUEST_ID_RE.match(incoming_id)
            else str(uuid.uuid4())
        )
        request.state.request_id = request_id
        start = time.perf_counter()
        response = await call_next(request)
        duration_ms = round((time.perf_counter() - start) * 1000, 2)
        response.headers["X-Request-ID"] = request_id
        logger.info(
            "request_id=%s method=%s path=%s status=%s duration_ms=%s",
            request_id,
            request.method,
            request.url.path,
            response.status_code,
            duration_ms,
        )
        return response

    @application.exception_handler(CommerceError)
    async def commerce_error_handler(_request: Request, exc: CommerceError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error": {
                    "code": exc.code,
                    "message": exc.message,
                    "details": exc.details,
                },
                "detail": exc.message,
            },
        )

    @application.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        request_id = getattr(request.state, "request_id", None)
        logger.exception("Unhandled exception request_id=%s: %s", request_id, exc)
        return JSONResponse(
            status_code=500,
            content={
                "error": {
                    "code": "INTERNAL_ERROR",
                    "message": "An unexpected error occurred.",
                },
                "detail": "An unexpected error occurred.",
            },
        )

    application.include_router(health.router)
    application.include_router(auth.router)
    application.include_router(profile.router)
    application.include_router(eval_router.router)
    application.include_router(restaurants.router)
    application.include_router(cart.router)
    application.include_router(orders.router)
    application.include_router(chat.router)

    if get_mcp_asgi_app is not None:
        mcp_app = get_mcp_asgi_app()
        application.mount("/mcp", mcp_app)
        application.add_middleware(_MCPNoRedirectMiddleware, mcp_app=mcp_app)
        application.state.mcp_mounted = True
        application.state.mcp_app = mcp_app
    else:
        application.state.mcp_mounted = False

    return application


app = create_app()
