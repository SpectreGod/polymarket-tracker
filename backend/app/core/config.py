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

    # ── Stripe billing (leave blank to keep everything free until you set up) ──
    STRIPE_SECRET_KEY: Optional[str] = None
    STRIPE_PRICE_ID: Optional[str] = None          # the monthly subscription price ID
    STRIPE_WEBHOOK_SECRET: Optional[str] = None
    APP_URL: str = "https://copy-whales.vercel.app"  # for Stripe redirect URLs
    SUBSCRIPTION_PRICE_LABEL: str = "$29/mo"
    ADMIN_KEY: Optional[str] = None   # for owner comp-access grants

    # DB
    DB_PATH: str = "polymarket.db"

    class Config:
        env_file = ".env"


settings = Settings()
