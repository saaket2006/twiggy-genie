"""Application settings loaded from environment / .env file."""

from __future__ import annotations

import logging
from functools import lru_cache
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger(__name__)

_DEFAULT_DEV_SECRET = "dev-insecure-change-me-in-production-twiggy-genie-2026"
_MIN_SECRET_KEY_LENGTH = 32
ALLOWED_JWT_ALGORITHMS = frozenset({"HS256", "HS384", "HS512"})


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Twiggy Genie API"
    APP_ENV: str = "development"

    DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@localhost:5432/twiggy_genie"
    DB_POOL_SIZE: int = 10
    DB_MAX_OVERFLOW: int = 20

    SECRET_KEY: str = _DEFAULT_DEV_SECRET
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    JWT_ALGORITHM: str = "HS256"

    ALLOWED_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    EVAL_TOKEN_ENABLED: bool = True
    EVAL_TOKEN_SECRET: str | None = None

    MCP_ENABLE_DNS_REBINDING_PROTECTION: bool = False
    MCP_ALLOWED_HOSTS: str = "localhost,127.0.0.1,backend"
    RATE_LIMIT_ENABLED: bool = True
    TRUSTED_PROXY_IPS: str = ""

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

    @field_validator("JWT_ALGORITHM")
    @classmethod
    def validate_jwt_algorithm(cls, value: str) -> str:
        alg = (value or "").strip().upper()
        if alg not in ALLOWED_JWT_ALGORITHMS:
            raise ValueError(
                f"Unsupported JWT_ALGORITHM '{value}'. Must be one of: {', '.join(sorted(ALLOWED_JWT_ALGORITHMS))}"
            )
        return alg

    @property
    def allowed_origins_list(self) -> list[str]:
        origins = [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]
        if "*" in origins:
            raise ValueError(
                "ALLOWED_ORIGINS must not contain '*' when credentials are enabled."
            )
        return origins or ["http://localhost:5173", "http://127.0.0.1:5173"]

    @property
    def mcp_allowed_hosts_list(self) -> list[str]:
        hosts = [h.strip() for h in self.MCP_ALLOWED_HOSTS.split(",") if h.strip()]
        return hosts or ["localhost", "127.0.0.1", "backend"]

    def validate_production_secrets(self) -> None:
        is_prod = self.APP_ENV.lower() in {"prod", "production"}
        if is_prod:
            if not self.SECRET_KEY or self.SECRET_KEY == _DEFAULT_DEV_SECRET or len(self.SECRET_KEY) < _MIN_SECRET_KEY_LENGTH:
                raise RuntimeError(
                    "FATAL: In production, SECRET_KEY must be set to a strong random value "
                    f"of at least {_MIN_SECRET_KEY_LENGTH} characters (not the default dev secret)."
                )
        if "*" in [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]:
            raise RuntimeError(
                "ALLOWED_ORIGINS must not contain '*' when credentials are enabled."
            )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    settings = Settings()
    settings.validate_production_secrets()
    return settings


settings = get_settings()
