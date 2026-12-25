"""Twiggy Genie FastAPI application entrypoint."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import auth, cart, chat, eval as eval_router, health, orders, profile, restaurants
from app.commerce.exceptions import CommerceError
from app.core.config import get_settings
from app.core.database import init_db

logger = logging.getLogger(__name__)

try:
    from app.mcp.server import get_mcp_asgi_app, get_mcp_lifespan
except ImportError as exc:
    logger.warning("MCP server module not available yet: %s", exc)
    get_mcp_asgi_app = None  # type: ignore[assignment]
    get_mcp_lifespan = None  # type: ignore[assignment]


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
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

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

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

    application.include_router(health.router)
    application.include_router(auth.router)
    application.include_router(profile.router)
    application.include_router(eval_router.router)
    application.include_router(restaurants.router)
    application.include_router(cart.router)
    application.include_router(orders.router)
    application.include_router(chat.router)

    if get_mcp_asgi_app is not None:
        application.mount("/mcp", get_mcp_asgi_app())
        application.state.mcp_mounted = True
    else:
        application.state.mcp_mounted = False

    return application


app = create_app()
