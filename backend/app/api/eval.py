"""Evaluation token provisioning endpoint.

Exact contract:
  POST /api/eval/token
  Input:  {"diet", "allergens", "city", "budget"}
  Output: {"token": "..."}
"""

from __future__ import annotations

import secrets

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import rate_limit_eval_token
from app.schemas import EvalTokenRequest, EvalTokenResponse
from app.services.auth_service import create_eval_user_and_token

router = APIRouter(prefix="/api/eval", tags=["eval"])


@router.post(
    "/token",
    response_model=EvalTokenResponse,
    dependencies=[Depends(rate_limit_eval_token)],
)
def issue_eval_token(
    payload: EvalTokenRequest,
    x_eval_secret: str | None = Header(default=None, alias="X-Eval-Secret"),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    settings = get_settings()
    if not settings.EVAL_TOKEN_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Eval token endpoint is disabled.",
        )
    if settings.EVAL_TOKEN_SECRET:
        if not x_eval_secret or not secrets.compare_digest(x_eval_secret, settings.EVAL_TOKEN_SECRET):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Invalid or missing eval token secret.",
            )
    _, token = create_eval_user_and_token(
        db,
        diet=payload.diet,
        allergens=payload.allergens,
        city=payload.city,
        budget=payload.budget,
    )
    return {"token": token}
