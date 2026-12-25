"""Restaurant discovery and menu routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.commerce import service as commerce_service
from app.core.database import get_db
from app.models import User

router = APIRouter(prefix="/api/restaurants", tags=["restaurants"])


@router.get("")
def list_restaurants(
    city: str | None = Query(default=None),
    cuisine: str | None = Query(default=None),
    query: str | None = Query(default=None),
    min_rating: float | None = Query(default=None, ge=0.0, le=5.0),
    max_price_band: int | None = Query(default=None, ge=1, le=4),
    open_only: bool = Query(default=False),
    max_eta_minutes: int | None = Query(default=None, ge=1),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    return commerce_service.search_restaurants(
        db,
        current_user,
        city=city,
        cuisine=cuisine,
        query=query,
        min_rating=min_rating,
        max_price_band=max_price_band,
        open_only=open_only,
        max_eta_minutes=max_eta_minutes,
    )


@router.get("/{restaurant_id}")
def get_restaurant_detail(
    restaurant_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    return commerce_service.get_restaurant(db, current_user, restaurant_id)


@router.get("/{restaurant_id}/menu")
def get_restaurant_menu(
    restaurant_id: str,
    veg_only: bool = Query(default=False),
    jain_only: bool = Query(default=False),
    max_spice: int | None = Query(default=None, ge=0, le=5),
    max_price: int | None = Query(default=None, ge=1),
    exclude_allergens: str | None = Query(
        default=None,
        description="Comma-separated allergens to exclude",
    ),
    include_filtered_out: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    allergens_list = (
        [item.strip() for item in exclude_allergens.split(",") if item.strip()]
        if exclude_allergens
        else None
    )
    return commerce_service.get_menu(
        db,
        current_user,
        restaurant_id,
        veg_only=veg_only,
        jain_only=jain_only,
        max_spice=max_spice,
        max_price=max_price,
        exclude_allergens=allergens_list,
        include_filtered_out=include_filtered_out,
    )
