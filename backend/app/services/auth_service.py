"""Authentication and user profile service."""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone
from typing import Iterable

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.commerce.exceptions import CommerceError, ConflictError, ValidationError
from app.core.guardrails import normalize_allergens, normalize_diet
from app.core.security import (
    MAX_PASSWORD_BYTES,
    create_access_token,
    dummy_verify_password,
    hash_password,
    verify_password,
)
from app.models import User

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def serialize_user(user: User) -> dict[str, object]:
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "city": user.city,
        "delivery_address": user.delivery_address,
        "lat": user.lat,
        "lng": user.lng,
        "diet": user.diet,
        "allergens": list(user.allergens or []),
        "default_budget": user.default_budget,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "updated_at": user.updated_at.isoformat() if user.updated_at else None,
    }


def signup_user(
    db: Session,
    *,
    name: str,
    email: str,
    password: str,
    city: str = "Bengaluru",
    delivery_address: str = "",
    lat: float | None = None,
    lng: float | None = None,
    diet: str = "veg",
    allergens: Iterable[str] | None = None,
    default_budget: int = 500,
) -> tuple[User, str]:
    normalized_email = email.strip().lower()
    if not normalized_email or not _EMAIL_RE.match(normalized_email):
        raise ValidationError("A valid email address is required.", code="INVALID_EMAIL")
    if len(password) < 6:
        raise ValidationError("Password must be at least 6 characters.", code="WEAK_PASSWORD")
    if len(password.encode("utf-8")) > MAX_PASSWORD_BYTES:
        raise ValidationError("Password must be at most 72 bytes.", code="PASSWORD_TOO_LONG")
    if default_budget < 50:
        raise ValidationError("Default budget must be at least ₹50.", code="INVALID_BUDGET")

    try:
        clean_diet = normalize_diet(diet)
    except ValueError as exc:
        raise ValidationError(str(exc), code="INVALID_DIET") from exc

    existing = db.execute(select(User).where(User.email == normalized_email)).scalar_one_or_none()
    if existing is not None:
        raise ConflictError("An account with this email already exists.", code="EMAIL_EXISTS")

    try:
        password_hash = hash_password(password)
    except ValueError as exc:
        raise ValidationError(str(exc), code="PASSWORD_TOO_LONG") from exc

    now = _utcnow()
    user = User(
        id=str(uuid.uuid4()),
        name=name.strip() or "Twiggy User",
        email=normalized_email,
        password_hash=password_hash,
        city=(city or "Bengaluru").strip(),
        delivery_address=(delivery_address or "").strip(),
        lat=lat,
        lng=lng,
        diet=clean_diet,
        allergens=normalize_allergens(allergens),
        default_budget=int(default_budget),
        created_at=now,
        updated_at=now,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("An account with this email already exists.", code="EMAIL_EXISTS") from exc
    db.refresh(user)

    token = create_access_token(subject=user.id)
    return user, token


def login_user(db: Session, *, email: str, password: str) -> tuple[User, str]:
    normalized_email = email.strip().lower()
    user = db.execute(select(User).where(User.email == normalized_email)).scalar_one_or_none()
    if user is None:
        # Mitigate timing side-channel user enumeration.
        dummy_verify_password(password)
        raise CommerceError(
            "Invalid email or password.",
            code="INVALID_CREDENTIALS",
            status_code=401,
        )
    if not verify_password(password, user.password_hash):
        raise CommerceError(
            "Invalid email or password.",
            code="INVALID_CREDENTIALS",
            status_code=401,
        )

    token = create_access_token(subject=user.id)
    return user, token


def update_user_profile(
    db: Session,
    user: User,
    *,
    name: str | None = None,
    city: str | None = None,
    delivery_address: str | None = None,
    lat: float | None = None,
    lng: float | None = None,
    diet: str | None = None,
    allergens: Iterable[str] | None = None,
    default_budget: int | None = None,
) -> User:
    if name is not None:
        cleaned_name = name.strip()
        if not cleaned_name:
            raise ValidationError("Name cannot be empty.", code="INVALID_NAME")
        user.name = cleaned_name
    if city is not None:
        user.city = city.strip() or user.city
    if delivery_address is not None:
        user.delivery_address = delivery_address.strip()
    if lat is not None:
        user.lat = float(lat)
    if lng is not None:
        user.lng = float(lng)
    if diet is not None:
        try:
            user.diet = normalize_diet(diet)
        except ValueError as exc:
            raise ValidationError(str(exc), code="INVALID_DIET") from exc
    if allergens is not None:
        user.allergens = normalize_allergens(allergens)
    if default_budget is not None:
        if default_budget < 50:
            raise ValidationError("Default budget must be at least ₹50.", code="INVALID_BUDGET")
        user.default_budget = int(default_budget)

    user.updated_at = _utcnow()
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def create_eval_user_and_token(
    db: Session,
    *,
    diet: str = "veg",
    allergens: Iterable[str] | None = None,
    city: str = "Bengaluru",
    budget: int = 500,
) -> tuple[User, str]:
    """Create a fresh ephemeral eval user and return its signed bearer token."""
    try:
        clean_diet = normalize_diet(diet)
    except ValueError as exc:
        raise ValidationError(str(exc), code="INVALID_DIET") from exc

    short_id = uuid.uuid4().hex[:12]
    now = _utcnow()
    user = User(
        id=str(uuid.uuid4()),
        name=f"Eval User {short_id[:6]}",
        email=f"eval_{short_id}@twiggy.local",
        password_hash=hash_password(uuid.uuid4().hex),
        city=(city or "Bengaluru").strip(),
        delivery_address=f"Central {(city or 'Bengaluru').strip()}",
        lat=None,
        lng=None,
        diet=clean_diet,
        allergens=normalize_allergens(allergens),
        default_budget=max(50, int(budget)),
        created_at=now,
        updated_at=now,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(subject=user.id)
    return user, token
