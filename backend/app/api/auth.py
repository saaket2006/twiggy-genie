"""Authentication routes: signup, login, current user."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.rate_limit import rate_limit_auth
from app.models import User
from app.schemas import AuthResponse, LoginRequest, SignupRequest, UserResponse
from app.services.auth_service import login_user, serialize_user, signup_user

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post(
    "/signup",
    response_model=AuthResponse,
    status_code=201,
    dependencies=[Depends(rate_limit_auth)],
)
def signup(payload: SignupRequest, db: Session = Depends(get_db)) -> dict[str, object]:
    user, token = signup_user(
        db,
        name=payload.name,
        email=payload.email,
        password=payload.password,
        city=payload.city,
        delivery_address=payload.delivery_address,
        lat=payload.lat,
        lng=payload.lng,
        diet=payload.diet,
        allergens=payload.allergens,
        default_budget=payload.default_budget,
    )
    return {
        "token": token,
        "token_type": "bearer",
        "user": serialize_user(user),
    }


@router.post(
    "/login",
    response_model=AuthResponse,
    dependencies=[Depends(rate_limit_auth)],
)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> dict[str, object]:
    user, token = login_user(db, email=payload.email, password=payload.password)
    return {
        "token": token,
        "token_type": "bearer",
        "user": serialize_user(user),
    }


@router.get("/me", response_model=UserResponse)
def me(current_user: User = Depends(get_current_user)) -> dict[str, object]:
    return serialize_user(current_user)
