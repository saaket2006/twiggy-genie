"""Pydantic v2 request and response schemas for the Twiggy Genie API."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

DietType = Literal["veg", "jain", "eggetarian", "nonveg"]


class SignupRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(..., min_length=1, max_length=120)
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)
    city: str = Field(default="Bengaluru", max_length=80)
    delivery_address: str = Field(default="", max_length=300)
    lat: float | None = None
    lng: float | None = None
    diet: DietType = "veg"
    allergens: list[str] = Field(default_factory=list)
    default_budget: int = Field(default=500, ge=50, le=50000)


class LoginRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)


class ProfileUpdateRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str | None = Field(default=None, min_length=1, max_length=120)
    city: str | None = Field(default=None, max_length=80)
    delivery_address: str | None = Field(default=None, max_length=300)
    lat: float | None = None
    lng: float | None = None
    diet: DietType | None = None
    allergens: list[str] | None = None
    default_budget: int | None = Field(default=None, ge=50, le=50000)


class UserResponse(BaseModel):
    id: str
    name: str
    email: str
    city: str
    delivery_address: str
    lat: float | None = None
    lng: float | None = None
    diet: str
    allergens: list[str]
    default_budget: int
    created_at: str | None = None
    updated_at: str | None = None


class AuthResponse(BaseModel):
    token: str
    token_type: str = "bearer"
    user: UserResponse


class EvalTokenRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    diet: DietType = "veg"
    allergens: list[str] = Field(default_factory=list)
    city: str = Field(default="Bengaluru", max_length=80)
    budget: int = Field(default=500, ge=50, le=50000)


class EvalTokenResponse(BaseModel):
    token: str


class AddCartItemRequest(BaseModel):
    dish_id: str = Field(..., min_length=1, max_length=32)
    quantity: int = Field(default=1, ge=1, le=50)


class UpdateCartItemRequest(BaseModel):
    quantity: int = Field(..., ge=0, le=50)


class PreviewOrderRequest(BaseModel):
    delivery_address: str | None = Field(default=None, max_length=300)


class PlaceOrderRequest(BaseModel):
    confirmation_id: str = Field(..., min_length=1, max_length=64)
    budget_override_confirmed: bool = False


class CancelOrderRequest(BaseModel):
    reason: str | None = Field(default=None, max_length=300)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    conversation_id: str | None = Field(default=None, max_length=64)


class HealthResponse(BaseModel):
    status: str = "ok"
    app: str
    database: str
    mcp_mounted: bool
    extra: dict[str, Any] = Field(default_factory=dict)
