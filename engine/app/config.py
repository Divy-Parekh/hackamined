import os
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    DATABASE_URL: str = os.getenv("DATABASE_URL", "postgresql://postgres:password@localhost:5432/restaurant_ai")
    WEBHOOK_CALLBACK_URL: str = os.getenv("WEBHOOK_CALLBACK_URL", "http://localhost:3001/webhook/analysis-complete")
    PORT: int = int(os.getenv("PYTHON_ENGINE_PORT", "8000"))

    class Config:
        env_file = "../.env"

settings = Settings()
