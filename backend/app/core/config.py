"""Application settings loaded from environment / .env file."""

from __future__ import annotations

import logging
from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger(__name__)

_DEFAULT_DEV_SECRET = "dev-insecure-change-me-in-production-twiggy-genie-2026"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Twiggy Genie API"
    APP_ENV: str = "development"

    DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@localhost:5432/twiggy_genie"

    SECRET_KEY: str = _DEFAULT_DEV_SECRET
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    JWT_ALGORITHM: str = "HS256"

    ALLOWED_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    CONFIRMATION_TTL_MINUTES: int = 10
    BUDGET_ESCALATION_THRESHOLD: int = 2000
    TRAVEL_SPEED_KMH: float = 17.0
    PICKUP_BUFFER_MINUTES: int = 4
    ORDER_SIMULATOR_STEP_SECONDS: int = 15

    LLM_PROVIDER: Literal["gemini", "openai", "anthropic", "mock", "auto", "rule_based"] = "auto"
    LLM_MODEL: str = ""
    GOOGLE_API_KEY: str = ""
    OPENAI_API_KEY: str = ""
    ANTHROPIC_API_KEY: str = ""

    MCP_INTERNAL_URL: str = "http://127.0.0.1:8000/mcp"

    @property
    def allowed_origins_list(self) -> list[str]:
        origins = [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]
        return origins or ["http://localhost:5173", "http://127.0.0.1:5173"]

    def validate_production_secrets(self) -> None:
        if self.APP_ENV.lower() in {"prod", "production"} and self.SECRET_KEY == _DEFAULT_DEV_SECRET:
            logger.warning(
                "SECURITY WARNING: Using default development SECRET_KEY in production! "
                "Set a strong SECRET_KEY environment variable."
            )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    settings = Settings()
    settings.validate_production_secrets()
    return settings


settings = get_settings()
