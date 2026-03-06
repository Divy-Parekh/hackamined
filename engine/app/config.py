"""
Configuration module — reads environment variables via pydantic-settings.
All secrets and connection strings are loaded from .env or system environment.
"""

from pydantic_settings import BaseSettings
from pydantic import Field
from functools import lru_cache


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    # ── Database ─────────────────────────────────────────────
    DATABASE_URL: str = Field(
        default="postgresql+pg8000://postgres:password@localhost:5432/restaurant_ai",
        description="PostgreSQL connection string"
    )

    # ── Redis ────────────────────────────────────────────────
    REDIS_URL: str = Field(
        default="redis://localhost:6379",
        description="Redis connection string"
    )

    # ── AI / LLM ─────────────────────────────────────────────
    GEMINI_API_KEY: str = Field(
        default="",
        description="Google Gemini API key for AI strategist"
    )

    # ── Service URLs ─────────────────────────────────────────
    WEBHOOK_CALLBACK_URL: str = Field(
        default="http://localhost:3001/webhook/analysis-complete",
        description="Node.js webhook endpoint for completion callbacks"
    )

    PYTHON_ENGINE_PORT: int = Field(
        default=8000,
        description="Port for the FastAPI server"
    )

    # ── Engine Config ────────────────────────────────────────
    UPSELL_RULES_TTL: int = Field(
        default=3600,
        description="TTL in seconds for cached upsell rules in Redis"
    )

    MAX_UPSELL_RULES: int = Field(
        default=20,
        description="Maximum number of upsell rules to generate per analysis"
    )

    WEBHOOK_MAX_RETRIES: int = Field(
        default=3,
        description="Maximum retry attempts for webhook callbacks"
    )

    model_config = {
        "env_file": "../.env",
        "env_file_encoding": "utf-8",
        "case_sensitive": True,
    }


@lru_cache()
def get_settings() -> Settings:
    """
    Cached settings singleton.
    Uses lru_cache so the .env file is only read once.
    """
    return Settings()
