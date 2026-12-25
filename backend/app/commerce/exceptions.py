"""Domain exceptions for Twiggy Genie commerce operations."""

from __future__ import annotations

from typing import Any


class CommerceError(Exception):
    """Base error for commerce/domain failures with HTTP status and machine code."""

    def __init__(
        self,
        message: str,
        *,
        code: str = "COMMERCE_ERROR",
        status_code: int = 400,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code
        self.details = details or {}


class NotFoundError(CommerceError):
    def __init__(self, message: str, code: str = "NOT_FOUND") -> None:
        super().__init__(message, code=code, status_code=404)


class ForbiddenError(CommerceError):
    def __init__(self, message: str, code: str = "FORBIDDEN") -> None:
        super().__init__(message, code=code, status_code=403)


class ConflictError(CommerceError):
    def __init__(
        self,
        message: str,
        code: str = "CONFLICT",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message, code=code, status_code=409, details=details)


class GuardrailViolationError(CommerceError):
    def __init__(
        self,
        message: str,
        code: str = "GUARDRAIL_VIOLATION",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message, code=code, status_code=400, details=details)


class ValidationError(CommerceError):
    def __init__(
        self,
        message: str,
        code: str = "VALIDATION_ERROR",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message, code=code, status_code=400, details=details)
