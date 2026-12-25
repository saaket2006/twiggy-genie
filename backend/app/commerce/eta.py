"""Haversine distance and deterministic delivery ETA calculator."""

from __future__ import annotations

import math
from typing import Tuple

from app.core.config import get_settings

CITY_CENTERS: dict[str, Tuple[float, float]] = {
    "bengaluru": (12.9716, 77.5946),
    "mumbai": (19.0760, 72.8777),
    "delhi": (28.6139, 77.2090),
    "hyderabad": (17.3850, 78.4867),
    "chennai": (13.0827, 80.2707),
    "pune": (18.5204, 73.8567),
}

DEFAULT_COORDS: Tuple[float, float] = CITY_CENTERS["bengaluru"]


def get_city_center(city: str | None) -> Tuple[float, float]:
    if not city:
        return DEFAULT_COORDS
    return CITY_CENTERS.get(city.strip().lower(), DEFAULT_COORDS)


def resolve_user_coords(
    user_lat: float | None,
    user_lng: float | None,
    user_city: str | None,
    fallback_city: str | None = None,
) -> Tuple[float, float]:
    if user_lat is not None and user_lng is not None:
        return (float(user_lat), float(user_lng))
    if user_city:
        city_key = user_city.strip().lower()
        if city_key in CITY_CENTERS:
            return CITY_CENTERS[city_key]
    return get_city_center(fallback_city)


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Compute great-circle distance in kilometers between two coordinates."""
    r = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return r * c


def calculate_delivery_eta_minutes(
    prep_minutes: int,
    restaurant_lat: float,
    restaurant_lng: float,
    user_lat: float | None = None,
    user_lng: float | None = None,
    user_city: str | None = None,
    restaurant_city: str | None = None,
    speed_kmh: float | None = None,
    pickup_buffer_minutes: int | None = None,
) -> int:
    """Calculate ETA using the exact shared formula:

    ETA = prep_minutes + max(5, round((haversine_km / speed_kmh) * 60 + pickup_buffer))
    """
    settings = get_settings()
    speed = speed_kmh if speed_kmh is not None else settings.TRAVEL_SPEED_KMH
    pickup_buffer = (
        pickup_buffer_minutes
        if pickup_buffer_minutes is not None
        else settings.PICKUP_BUFFER_MINUTES
    )
    if speed <= 0:
        speed = 17.0

    target_lat, target_lng = resolve_user_coords(
        user_lat=user_lat,
        user_lng=user_lng,
        user_city=user_city,
        fallback_city=restaurant_city,
    )
    distance_km = haversine_km(restaurant_lat, restaurant_lng, target_lat, target_lng)
    travel_minutes = max(5, round((distance_km / speed) * 60.0 + pickup_buffer))
    return int(prep_minutes) + int(travel_minutes)


def calculate_delivery_fee(subtotal: int) -> int:
    """Delivery fee schedule: ₹29 if < 300, ₹19 if 300..599, ₹0 if >= 600."""
    if subtotal <= 0:
        return 0
    if subtotal < 300:
        return 29
    if subtotal < 600:
        return 19
    return 0
