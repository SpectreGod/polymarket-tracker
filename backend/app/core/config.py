from pydantic_settings import BaseSettings
from typing import Optional


class Settings(BaseSettings):
    # Twilio
    TWILIO_ACCOUNT_SID: Optional[str] = None
    TWILIO_AUTH_TOKEN: Optional[str] = None
    TWILIO_FROM_NUMBER: Optional[str] = None
    TWILIO_FROM_WHATSAPP: Optional[str] = None

    # Alert recipient
    ALERT_TO_NUMBER: Optional[str] = None
    ALERT_TO_WHATSAPP: Optional[str] = None

    # Tracking config
    POLL_INTERVAL_SECONDS: int = 30
    LEADERBOARD_SIZE: int = 50
    MIN_TRADE_SIZE_USDC: float = 100.0

    # Polymarket CLOB API — leave blank to auto-generate a throwaway wallet
    POLY_PRIVATE_KEY: Optional[str] = None

    # Alchemy Polygon RPC key (free at alchemy.com) — enables auto-leaderboard
    ALCHEMY_API_KEY: Optional[str] = None

    # CORS — space-separated list of allowed origins, e.g. "https://myapp.vercel.app"
    ALLOWED_ORIGINS: str = "http://localhost:3000 http://localhost:3001"

    # DB
    DB_PATH: str = "polymarket.db"

    class Config:
        env_file = ".env"


settings = Settings()
