"""Shared pytest fixtures for Twiggy Genie backend tests."""

from __future__ import annotations

import pytest


@pytest.fixture(autouse=True)
def _reset_rate_limiter() -> None:
    """Prevent module-level sliding-window counters from leaking across tests."""
    try:
        from app.core.rate_limit import default_rate_limiter

        default_rate_limiter.reset()
    except ImportError:
        pass
