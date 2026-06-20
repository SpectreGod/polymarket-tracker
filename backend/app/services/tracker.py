"""
Background polling loop.

Every POLL_INTERVAL_SECONDS:
  1. Refresh leaderboard (from Alchemy RPC if configured; otherwise uses DB wallets only)
  2. Poll tracked wallets for new trades via data-api.polymarket.com/activity
  3. On new trade → save to SQLite → send SMS/WhatsApp alert

Wallets are tracked if:
  - They appear on the auto-generated leaderboard (requires ALCHEMY_API_KEY)
  - OR a user added them manually via POST /api/wallets/add
"""

import asyncio
import logging
from datetime import datetime
from ..core.config import settings
from ..models.database import SessionLocal, WalletDB, TradeDB
from .polymarket import (
    fetch_leaderboard,
    fetch_wallet_trades,
    normalise_activity_trade,
    extract_address,
    extract_profit,
)
from .notifier import send_trade_alert

logger = logging.getLogger(__name__)

_seen_ids:     set[str]  = set()
_last_lb_ts:   float     = 0.0
_tracker_start: datetime = datetime.utcnow()   # only alert on trades AFTER this
LB_INTERVAL = 600


async def start_tracker():
    _preload_seen_ids()
    logger.info("Whale tracker started — poll interval: %ds", settings.POLL_INTERVAL_SECONDS)

    while True:
        try:
            await _maybe_refresh_leaderboard()
            await _poll_wallets()
        except Exception as e:
            logger.error("Tracker loop error: %s", e, exc_info=True)
        await asyncio.sleep(settings.POLL_INTERVAL_SECONDS)


def _preload_seen_ids():
    db = SessionLocal()
    try:
        ids = db.query(TradeDB.id).all()
        _seen_ids.update(r[0] for r in ids)
        logger.info("Pre-loaded %d known trade IDs from DB", len(_seen_ids))
    finally:
        db.close()


async def _maybe_refresh_leaderboard():
    import time
    global _last_lb_ts
    if time.time() - _last_lb_ts < LB_INTERVAL:
        return
    _last_lb_ts = time.time()

    rows = await fetch_leaderboard(limit=settings.LEADERBOARD_SIZE)
    if not rows:
        logger.debug("No leaderboard data (add ALCHEMY_API_KEY to enable auto-discovery)")
        return

    db = SessionLocal()
    try:
        for rank, row in enumerate(rows, 1):
            addr = extract_address(row)
            if not addr:
                continue
            profit = extract_profit(row)
            label  = row.get("label", "")
            existing = db.query(WalletDB).filter(WalletDB.address == addr).first()
            if existing:
                if not existing.is_custom:
                    existing.rank = rank
                existing.daily_profit = profit
                if label and not existing.label:
                    existing.label = label
                existing.last_updated = datetime.utcnow()
            else:
                db.add(WalletDB(
                    address=addr,
                    rank=rank,
                    daily_profit=profit,
                    label=label or None,
                    last_updated=datetime.utcnow(),
                ))
        db.commit()
        logger.info("Leaderboard refreshed: %d wallets", len(rows))
    finally:
        db.close()


async def _poll_wallets():
    db = SessionLocal()
    try:
        # Top 20 every cycle; positions 21-50 every 3rd cycle
        import time
        cycle = int(time.time() / settings.POLL_INTERVAL_SECONDS)
        if cycle % 3 == 0:
            wallets = db.query(WalletDB).order_by(WalletDB.rank).limit(50).all()
        else:
            wallets = db.query(WalletDB).order_by(WalletDB.rank).limit(20).all()

        new_trades: list[tuple] = []

        for wallet in wallets:
            try:
                raw_list = await fetch_wallet_trades(wallet.address, limit=20)
                for raw in raw_list:
                    parsed = normalise_activity_trade(raw, wallet.address)
                    if not parsed:
                        continue
                    tid = parsed["id"]
                    if tid in _seen_ids:
                        continue
                    if db.query(TradeDB).filter(TradeDB.id == tid).first():
                        _seen_ids.add(tid)
                        continue

                    _seen_ids.add(tid)
                    db.add(TradeDB(**parsed))
                    new_trades.append((wallet, parsed))

                await asyncio.sleep(0.5)  # gentle rate-limiting
            except Exception as e:
                logger.warning("Poll error for %s: %s", wallet.address[:10], e)

        if new_trades:
            db.commit()

        # SMS alerts disabled — dashboard is the primary alert surface.
        # Re-enable by uncommenting and setting Twilio keys in .env
        # for wallet, trade in new_trades:
        #     ts = trade.get("timestamp")
        #     if ts and isinstance(ts, datetime) and ts < _tracker_start:
        #         continue
        #     if trade["usdc_amount"] >= settings.MIN_TRADE_SIZE_USDC:
        #         await send_trade_alert(wallet, trade)

        if new_trades:
            db.commit()
            logger.info("Saved %d new trades", len(new_trades))

    finally:
        db.close()
