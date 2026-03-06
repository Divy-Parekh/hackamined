import os
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    NODE_SERVER_URL: str = os.getenv("NODE_SERVER_URL", "http://localhost:3001")
    PORT: int = int(os.getenv("VOICE_AGENT_PORT", "8001"))

    class Config:
        env_file = ".env"

settings = Settings()
