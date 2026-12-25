"""Deterministic order lifecycle simulator."""

from __future__ import annotations

from datetime import datetime, timezone

from app.core.config import get_settings

ORDER_STATUS_FLOW: tuple[str, ...] = (
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
)

CANCELLABLE_STATUSES: frozenset[str] = frozenset({"PLACED", "ACCEPTED", "PREPARING"})

STATUS_NOTES: dict[str, str] = {
    "PLACED": "Order placed and sent to the restaurant.",
    "ACCEPTED": "Restaurant accepted your order.",
    "PREPARING": "Kitchen is freshly preparing your meal.",
    "OUT_FOR_DELIVERY": "Delivery partner picked up your order and is on the way.",
    "DELIVERED": "Order delivered. Enjoy your meal!",
    "CANCELLED": "Order was cancelled.",
}


def ensure_utc(dt: datetime | None) -> datetime:
    if dt is None:
        return datetime.now(timezone.utc)
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def target_status_for_elapsed(
    created_at: datetime,
    now: datetime | None = None,
    step_seconds: int | None = None,
) -> tuple[str, int]:
    """Compute simulated order status and step index based on elapsed seconds."""
    settings = get_settings()
    step = step_seconds if step_seconds is not None else settings.ORDER_SIMULATOR_STEP_SECONDS
    step = max(1, int(step))

    current_time = ensure_utc(now)
    created_utc = ensure_utc(created_at)
    elapsed = max(0.0, (current_time - created_utc).total_seconds())
    idx = min(len(ORDER_STATUS_FLOW) - 1, int(elapsed // step))
    return ORDER_STATUS_FLOW[idx], idx
