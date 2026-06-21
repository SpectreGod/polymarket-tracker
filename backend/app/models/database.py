from sqlalchemy import (
    create_engine, Column, String, Float, Integer,
    Boolean, DateTime, Text, Index
)
from sqlalchemy.orm import declarative_base, sessionmaker
from datetime import datetime
from ..core.config import settings

SYNC_DATABASE_URL = f"sqlite:///{settings.DB_PATH}"

engine = create_engine(
    SYNC_DATABASE_URL,
    connect_args={"check_same_thread": False},
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class WalletDB(Base):
    __tablename__ = "wallets"
    address = Column(String, primary_key=True)
    rank = Column(Integer)
    daily_profit = Column(Float, default=0)
    total_profit = Column(Float, default=0)
    volume_24h = Column(Float, default=0)
    trade_count_24h = Column(Integer, default=0)
    win_rate = Column(Float, default=0)
    is_custom = Column(Boolean, default=False)
    label = Column(String, nullable=True)
    last_updated = Column(DateTime, default=datetime.utcnow)


class TradeDB(Base):
    __tablename__ = "trades"
    id = Column(String, primary_key=True)
    wallet_address = Column(String, nullable=False)
    market_id = Column(String)
    market_title = Column(Text)
    outcome = Column(String)
    side = Column(String)
    size = Column(Float)
    price = Column(Float)
    usdc_amount = Column(Float)
    timestamp = Column(DateTime)
    notified = Column(Boolean, default=False)
    market_url = Column(String)

    __table_args__ = (
        Index("idx_trades_ts", "timestamp"),
        Index("idx_trades_wallet", "wallet_address"),
    )


class MarketCacheDB(Base):
    __tablename__ = "market_cache"
    condition_id = Column(String, primary_key=True)
    title = Column(Text)
    slug = Column(String)
    yes_price = Column(Float)
    no_price = Column(Float)
    volume = Column(Float)
    cached_at = Column(DateTime, default=datetime.utcnow)


class AlertConfigDB(Base):
    __tablename__ = "alert_configs"
    id = Column(Integer, primary_key=True, autoincrement=True)
    phone_number = Column(String)
    min_trade_size = Column(Float, default=100.0)
    min_wallet_rank = Column(Integer, default=50)
    active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class SubscriberDB(Base):
    __tablename__ = "subscribers"
    id = Column(Integer, primary_key=True, autoincrement=True)
    email = Column(String, index=True)
    stripe_customer_id = Column(String)
    stripe_subscription_id = Column(String)
    access_token = Column(String, index=True)
    status = Column(String, default="active")   # active | canceled
    created_at = Column(DateTime, default=datetime.utcnow)
    current_period_end = Column(DateTime, nullable=True)


def init_db():
    Base.metadata.create_all(bind=engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
