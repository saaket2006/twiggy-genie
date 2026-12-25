"""Health check endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db

router = APIRouter(tags=["health"])


@router.get("/api/health")
def health_check(request: Request, db: Session = Depends(get_db)) -> dict[str, object]:
    db_status = "ok"
    try:
        db.execute(text("SELECT 1"))
    except Exception as exc:
        db_status = f"error: {type(exc).__name__}"

    return {
        "status": "ok" if db_status == "ok" else "degraded",
        "app": get_settings().APP_NAME,
        "database": db_status,
        "mcp_mounted": bool(getattr(request.app.state, "mcp_mounted", False)),
    }
