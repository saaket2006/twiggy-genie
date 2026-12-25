"""Password hashing (bcrypt) and JWT bearer token utilities."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
import jwt
from jwt import InvalidTokenError

from app.core.config import get_settings


class AuthenticationError(Exception):
    """Raised when a bearer token is missing, malformed, or expired."""


def hash_password(password: str) -> str:
    """Hash a plaintext password using bcrypt."""
    if not password:
        raise ValueError("Password must not be empty")
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against its bcrypt hash."""
    if not plain_password or not password_hash:
        return False
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            password_hash.encode("utf-8"),
        )
    except (ValueError, TypeError):
        return False


def create_access_token(
    subject: str,
    expires_minutes: int | None = None,
    extra_claims: dict[str, Any] | None = None,
) -> str:
    """Create a signed HS256 JWT with ``sub=user.id`` and ``exp``."""
    settings = get_settings()
    ttl = expires_minutes if expires_minutes is not None else settings.ACCESS_TOKEN_EXPIRE_MINUTES
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=ttl)

    payload: dict[str, Any] = {
        "sub": str(subject),
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    if extra_claims:
        for key, value in extra_claims.items():
            if key not in {"sub", "iat", "exp"}:
                payload[key] = value

    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> dict[str, Any]:
    """Decode and validate an HS256 JWT bearer token.

    Raises AuthenticationError on invalid, expired, or subject-less tokens.
    """
    settings = get_settings()
    if not token or not isinstance(token, str):
        raise AuthenticationError("Missing authentication token")

    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
            options={"require": ["sub", "exp"]},
        )
    except InvalidTokenError as exc:
        raise AuthenticationError(f"Invalid or expired token: {exc}") from exc

    sub = payload.get("sub")
    if not sub or not isinstance(sub, str):
        raise AuthenticationError("Token missing valid subject claim")

    return payload
