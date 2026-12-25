"""User profile routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import User
from app.schemas import ProfileUpdateRequest, UserResponse
from app.services.auth_service import serialize_user, update_user_profile

router = APIRouter(prefix="/api/profile", tags=["profile"])


@router.get("", response_model=UserResponse)
def get_profile(current_user: User = Depends(get_current_user)) -> dict[str, object]:
    return serialize_user(current_user)


@router.put("", response_model=UserResponse)
def put_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    updated = update_user_profile(
        db,
        current_user,
        name=payload.name,
        city=payload.city,
        delivery_address=payload.delivery_address,
        lat=payload.lat,
        lng=payload.lng,
        diet=payload.diet,
        allergens=payload.allergens,
        default_budget=payload.default_budget,
    )
    return serialize_user(updated)
