from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[1]
PROJECT_DIR = BACKEND_DIR.parent
DEV_SECRET = "firstrupee-local-dev-secret-change-in-prod-1602"


def _default_database_url() -> str:
    # Prefer a shared Postgres URL on Vercel. /tmp SQLite only as a last resort.
    if os.getenv("VERCEL") and not (
        os.getenv("DATABASE_URL") or os.getenv("POSTGRES_URL") or os.getenv("POSTGRES_PRISMA_URL")
    ):
        return "sqlite:////tmp/ventureville.db"
    return f"sqlite:///{(BACKEND_DIR / 'firstrupee.db').as_posix()}"


def _sqlalchemy_url(url: str) -> str:
    """Neon/Vercel often set postgresql://; SQLAlchemy needs the psycopg driver."""
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://") :]
    if url.startswith("postgresql://") and "+psycopg" not in url.split("://", 1)[0]:
        return "postgresql+psycopg://" + url[len("postgresql://") :]
    return url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(PROJECT_DIR / ".env", BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    environment: Literal["development", "test", "production"] = "development"
    database_url: str = Field(default_factory=_default_database_url)
    auth_secret_key: str = DEV_SECRET
    token_ttl_hours: int = Field(default=24 * 7, ge=1, le=24 * 30)
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ]
    frontend_dist: Path = PROJECT_DIR / "frontend" / "dist"
    log_level: str = "INFO"

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_database_url(cls, value: object) -> object:
        if isinstance(value, str) and value.strip():
            return _sqlalchemy_url(value.strip())
        return value

    ai_provider: Literal["local", "openai", "gemini"] = "local"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.0-flash"
    ai_timeout_seconds: float = 20.0

    rate_limit_simulation_per_minute: int = 25
    rate_limit_mentor_per_minute: int = 30
    rate_limit_auth_per_minute: int = 10

    @field_validator("cors_origins", mode="before")
    @classmethod
    def split_origins(cls, value: object) -> object:
        if isinstance(value, str) and not value.strip().startswith("["):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @model_validator(mode="after")
    def enforce_production_secrets(self) -> "Settings":
        if self.environment == "production":
            if (
                self.auth_secret_key == DEV_SECRET
                or len(self.auth_secret_key) < 32
                or "change-this" in self.auth_secret_key
            ):
                raise ValueError(
                    "AUTH_SECRET_KEY must be set to a random value of at least 32 characters in production."
                )
        return self

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def external_ai_configured(self) -> bool:
        return (self.ai_provider == "openai" and bool(self.openai_api_key)) or (
            self.ai_provider == "gemini" and bool(self.gemini_api_key)
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
