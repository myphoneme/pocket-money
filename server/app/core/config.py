from pydantic_settings import BaseSettings
from pathlib import Path


class Settings(BaseSettings):
    google_client_id: str = ""
    google_client_secret: str = ""
    jwt_secret: str = "change-me-in-production"
    jwt_algorithm: str = "HS256"
    jwt_expiry_hours: int = 24
    mongodb_url: str = "mongodb://localhost:27017"
    mongodb_database: str = "pocketmoney"
    server_host: str = "0.0.0.0"
    server_port: int = 8000
    gemini_api_key: str = ""

    model_config = {
        "env_file": str(Path(__file__).resolve().parents[3] / ".env"),
        "extra": "ignore",
    }


settings = Settings()
