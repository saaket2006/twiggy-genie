"""Shopping cart routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.commerce import service as commerce_service
from app.core.database import get_db
from app.models import User
from app.schemas import AddCartItemRequest, UpdateCartItemRequest

router = APIRouter(prefix="/api/cart", tags=["cart"])


@router.get("")
def get_cart(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    return commerce_service.view_cart(db, current_user)


@router.post("/items")
def add_item(
    payload: AddCartItemRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    return commerce_service.add_to_cart(
        db,
        current_user,
        dish_id=payload.dish_id,
        quantity=payload.quantity,
    )


@router.patch("/items/{dish_id}")
def patch_item(
    dish_id: str,
    payload: UpdateCartItemRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    return commerce_service.update_cart_item(
        db,
        current_user,
        dish_id=dish_id,
        quantity=payload.quantity,
    )


@router.delete("/items/{dish_id}")
def delete_item(
    dish_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    return commerce_service.remove_from_cart(db, current_user, dish_id=dish_id)


@router.delete("")
def empty_cart(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    return commerce_service.clear_cart(db, current_user)
