"""Order preview, placement, listing, tracking, and cancellation routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.commerce import service as commerce_service
from app.core.database import get_db
from app.models import User
from app.schemas import CancelOrderRequest, PlaceOrderRequest, PreviewOrderRequest

router = APIRouter(prefix="/api/orders", tags=["orders"])


@router.post("/preview")
def preview_order_route(
    payload: PreviewOrderRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    address = payload.delivery_address if payload else None
    return commerce_service.preview_order(db, current_user, delivery_address=address)


@router.post("", status_code=201)
def place_order_route(
    payload: PlaceOrderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    return commerce_service.place_order(
        db,
        current_user,
        confirmation_id=payload.confirmation_id,
        budget_override_confirmed=payload.budget_override_confirmed,
    )


@router.get("")
def list_orders_route(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    return commerce_service.list_orders(db, current_user)


@router.get("/{order_id}")
def get_order_route(
    order_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    return commerce_service.get_order(db, current_user, order_id)


@router.get("/{order_id}/track")
def track_order_route(
    order_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    return commerce_service.track_order(db, current_user, order_id)


@router.post("/{order_id}/cancel")
def cancel_order_route(
    order_id: str,
    payload: CancelOrderRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    reason = payload.reason if payload else None
    return commerce_service.cancel_order(db, current_user, order_id, reason=reason)
