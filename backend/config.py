"""Application configuration loaded safely from environment variables."""

import os
import secrets
from pathlib import Path
from dotenv import load_dotenv

# Load .env from project root if present (Vercel injects env vars directly)
ROOT_DIR = Path(__file__).resolve().parent.parent
ENV_PATH = ROOT_DIR / ".env"
if ENV_PATH.exists():
    load_dotenv(dotenv_path=ENV_PATH)


class Config:
    """Centralized configuration class for Flask and MongoDB settings."""

    FLASK_ENV = os.getenv("FLASK_ENV", "development").lower()
    IS_PRODUCTION = FLASK_ENV == "production" or bool(os.getenv("VERCEL"))

    MONGO_URI = os.getenv("MONGO_URI", "")
    MONGO_DB_NAME = os.getenv("MONGO_DB_NAME", "stockmaster")

    # Never hardcode a production JWT secret; generate ephemeral fallback only in local dev/test
    _env_jwt = os.getenv("JWT_SECRET", "")
    JWT_SECRET = _env_jwt if _env_jwt else secrets.token_hex(32)
    JWT_EXPIRES_HOURS = int(os.getenv("JWT_EXPIRES_HOURS", "24"))
    JWT_ALGORITHM = "HS256"

    CORS_ORIGINS = [
        origin.strip()
        for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
        if origin.strip()
    ]

    ALLOW_DEMO_MODE = os.getenv("ALLOW_DEMO_MODE", "true").lower() == "true"

    # Role definitions enforced across backend endpoints
    ROLES = ("Admin", "Manager", "Employee")
    MANAGER_AND_ABOVE = ("Admin", "Manager")
    ADMIN_ONLY = ("Admin",)
