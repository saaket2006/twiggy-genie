"""Liveness, readiness, and health check endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse, Response
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db

router = APIRouter(tags=["health"])


def _check_database(db: Session) -> str:
    try:
        db.execute(text("SELECT 1"))
        return "ok"
    except Exception as exc:
        return f"error: {type(exc).__name__}"


@router.get("/api/live")
def liveness_check() -> dict[str, object]:
    """Lightweight liveness probe (does not hit the database)."""
    return {
        "status": "ok",
        "app": get_settings().APP_NAME,
    }


@router.get("/api/ready")
def readiness_check(request: Request, db: Session = Depends(get_db)) -> JSONResponse:
    """Readiness probe verifying database connectivity (HTTP 503 if unreachable)."""
    db_status = _check_database(db)
    is_ready = db_status == "ok"
    payload = {
        "status": "ok" if is_ready else "unavailable",
        "app": get_settings().APP_NAME,
        "database": db_status,
        "mcp_mounted": bool(getattr(request.app.state, "mcp_mounted", False)),
    }
    return JSONResponse(status_code=200 if is_ready else 503, content=payload)


@router.api_route("/api/health", methods=["GET", "HEAD"])
def health_check(request: Request, db: Session = Depends(get_db)) -> Response:
    """Health check verifying database connectivity (HTTP 503 on failure)."""
    db_status = _check_database(db)
    is_healthy = db_status == "ok"
    status_code = 200 if is_healthy else 503
    payload = {
        "status": "ok" if is_healthy else "degraded",
        "app": get_settings().APP_NAME,
        "database": db_status,
        "mcp_mounted": bool(getattr(request.app.state, "mcp_mounted", False)),
    }
    response = JSONResponse(status_code=status_code, content=payload)
    if request.method == "HEAD":
        return Response(status_code=status_code, headers=dict(response.headers))
    return response
