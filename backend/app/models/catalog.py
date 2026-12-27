"""Restaurant and Dish catalog ORM models."""

from __future__ import annotations

from sqlalchemy import Boolean, CheckConstraint, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..core.database import Base, JSONType


class Restaurant(Base):
    __tablename__ = "restaurants"
    __table_args__ = (
        CheckConstraint(
            "price_band >= 1 AND price_band <= 4",
            name="ck_restaurants_price_band_range",
        ),
    )

    id: Mapped[str] = mapped_column(String(16), primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    city: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    cuisine: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lng: Mapped[float] = mapped_column(Float, nullable=False)
    rating: Mapped[float] = mapped_column(Float, nullable=False)
    open_hours: Mapped[str] = mapped_column(String(64), nullable=False)
    is_open: Mapped[bool] = mapped_column(Boolean, index=True, nullable=False, default=True)
    price_band: Mapped[int] = mapped_column(Integer, nullable=False)

    dishes: Mapped[list["Dish"]] = relationship(
        back_populates="restaurant", cascade="all, delete-orphan"
    )


class Dish(Base):
    __tablename__ = "dishes"
    __table_args__ = (
        CheckConstraint(
            "spice_level >= 0 AND spice_level <= 5",
            name="ck_dishes_spice_level_range",
        ),
        CheckConstraint("price >= 0", name="ck_dishes_price_non_negative"),
        CheckConstraint("prep_minutes >= 0", name="ck_dishes_prep_minutes_non_negative"),
        CheckConstraint(
            "veg_type IN ('veg', 'egg', 'nonveg')",
            name="ck_dishes_veg_type_valid",
        ),
    )

    id: Mapped[str] = mapped_column(String(16), primary_key=True)
    restaurant_id: Mapped[str] = mapped_column(
        String(16),
        ForeignKey("restaurants.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    veg_type: Mapped[str] = mapped_column(String(16), index=True, nullable=False)
    jain_friendly: Mapped[bool] = mapped_column(Boolean, index=True, nullable=False, default=False)
    spice_level: Mapped[int] = mapped_column(Integer, nullable=False)
    allergens: Mapped[list[str] | None] = mapped_column(JSONType, nullable=True)
    price: Mapped[int] = mapped_column(Integer, nullable=False)
    prep_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    rating: Mapped[float] = mapped_column(Float, nullable=False)

    restaurant: Mapped["Restaurant"] = relationship(back_populates="dishes")
