"""Password hashing (bcrypt), CSPRNG ID helpers, and JWT bearer token utilities."""

from __future__ import annotations

import secrets
import uuid
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from typing import Any

import bcrypt
import jwt
from jwt import InvalidTokenError

from app.core.config import ALLOWED_JWT_ALGORITHMS, get_settings

MAX_PASSWORD_BYTES = 72


class AuthenticationError(Exception):
    """Raised when a bearer token is missing, malformed, or expired."""


def generate_confirmation_id() -> str:
    """Generate a CSPRNG confirmation token ID (24 random bytes, URL-safe)."""
    return f"cnf_{secrets.token_urlsafe(24)}"


def generate_order_id() -> str:
    """Generate a CSPRNG order ID (24 random bytes, URL-safe)."""
    return f"ord_{secrets.token_urlsafe(24)}"


def hash_password(password: str) -> str:
    """Hash a plaintext password using bcrypt.

    Rejects empty passwords and passwords exceeding 72 UTF-8 bytes
    (required for bcrypt 5.0.0 compatibility).
    """
    if not password:
        raise ValueError("Password must not be empty")
    raw = password.encode("utf-8")
    if len(raw) > MAX_PASSWORD_BYTES:
        raise ValueError("Password must be at most 72 bytes.")
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(raw, salt).decode("utf-8")


@lru_cache(maxsize=1)
def _get_dummy_hash() -> bytes:
    """Lazily compute a dummy bcrypt hash for timing-safe login checks."""
    return bcrypt.hashpw(b"timing-side-channel-dummy-secret", bcrypt.gensalt(rounds=12))


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against its bcrypt hash."""
    if not plain_password or not password_hash:
        return False
    raw = plain_password.encode("utf-8")
    if len(raw) > MAX_PASSWORD_BYTES:
        return False
    try:
        return bcrypt.checkpw(raw, password_hash.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def dummy_verify_password(plain_password: str) -> None:
    """Run a constant-cost bcrypt check when a user record is not found."""
    raw = (plain_password or "").encode("utf-8")[:MAX_PASSWORD_BYTES]
    try:
        bcrypt.checkpw(raw, _get_dummy_hash())
    except (ValueError, TypeError):
        pass


def create_access_token(
    subject: str,
    expires_minutes: int | None = None,
    extra_claims: dict[str, Any] | None = None,
) -> str:
    """Create a signed JWT with ``sub=user.id``, ``iat``, ``exp``, and ``jti``."""
    settings = get_settings()
    if settings.JWT_ALGORITHM not in ALLOWED_JWT_ALGORITHMS:
        raise ValueError(f"Unsupported JWT algorithm: {settings.JWT_ALGORITHM}")

    ttl = expires_minutes if expires_minutes is not None else settings.ACCESS_TOKEN_EXPIRE_MINUTES
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=ttl)

    payload: dict[str, Any] = {
        "sub": str(subject),
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
        "jti": uuid.uuid4().hex,
    }
    if extra_claims:
        for key, value in extra_claims.items():
            if key not in {"sub", "iat", "exp", "jti"}:
                payload[key] = value

    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> dict[str, Any]:
    """Decode and validate a signed JWT bearer token.

    Verifies ``sub`` and ``exp`` claims using only allowlisted algorithms.
    Raises AuthenticationError on invalid, expired, or subject-less tokens.
    """
    settings = get_settings()
    if not token or not isinstance(token, str):
        raise AuthenticationError("Missing authentication token")

    algorithm = settings.JWT_ALGORITHM
    if algorithm not in ALLOWED_JWT_ALGORITHMS:
        raise AuthenticationError("Invalid or expired authentication token")

    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[algorithm],
            options={"require": ["sub", "exp"]},
        )
    except InvalidTokenError as exc:
        raise AuthenticationError("Invalid or expired authentication token") from exc

    sub = payload.get("sub")
    if not sub or not isinstance(sub, str):
        raise AuthenticationError("Invalid or expired authentication token")

    return payload
