from fastapi import APIRouter, Depends, HTTPException, Query, Request, Header
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from datetime import datetime, timedelta

from ..models.database import get_db, WalletDB, TradeDB, AlertConfigDB
from ..core.config import settings
from ..services.scanner import get_cached as get_scanner_cache
from ..services import billing


def require_subscription(x_access_token: Optional[str] = Header(None)):
    """Gate premium endpoints. If billing is disabled, everything stays free."""
    if not billing.billing_enabled():
        return  # free mode — no Stripe keys configured yet
    if not billing.is_active_token(x_access_token or ""):
        raise HTTPException(status_code=402, detail="Subscription required")

router = APIRouter()


# ── Pydantic schemas ────────────────────────────────────────────────────────

class AlertIn(BaseModel):
    phone_number: str
    min_trade_size: float = 100.0
    min_wallet_rank: int = 50


class WalletIn(BaseModel):
    address: str
    label: Optional[str] = None


# ── Helpers ─────────────────────────────────────────────────────────────────

def _fmt_wallet(w: WalletDB) -> dict:
    return {
        "address": w.address,
        "rank": w.rank,
        "daily_profit": w.daily_profit or 0,
        "total_profit": w.total_profit or 0,
        "volume_24h": w.volume_24h or 0,
        "trade_count_24h": w.trade_count_24h or 0,
        "win_rate": w.win_rate or 0,
        "is_custom": w.is_custom,
        "label": w.label,
        "last_updated": w.last_updated.isoformat() if w.last_updated else None,
    }


def _fmt_trade(t: TradeDB, db: Session) -> dict:
    wallet = db.query(WalletDB).filter(WalletDB.address == t.wallet_address).first()
    return {
        "id": t.id,
        "wallet_address": t.wallet_address,
        "wallet_rank": wallet.rank if wallet else None,
        "wallet_daily_profit": wallet.daily_profit if wallet else None,
        "wallet_label": (wallet.label if wallet else None),
        "market_id": t.market_id,
        "market_title": t.market_title,
        "outcome": t.outcome,
        "side": t.side,
        "size": t.size,
        "price": t.price,
        "usdc_amount": t.usdc_amount,
        "timestamp": (t.timestamp.isoformat() + "Z") if t.timestamp else None,
        "market_url": t.market_url,
        "notified": t.notified,
        "potential_return_pct": round((1 / t.price - 1) * 100, 1) if t.price and t.price > 0 else None,
    }


# ── Routes ──────────────────────────────────────────────────────────────────

@router.get("/leaderboard")
async def get_leaderboard(limit: int = Query(50, le=100), db: Session = Depends(get_db)):
    wallets = db.query(WalletDB).order_by(WalletDB.rank).limit(limit).all()
    return [_fmt_wallet(w) for w in wallets]


@router.get("/trades/recent")
async def get_recent_trades(
    limit: int = Query(50, le=200),
    hours: int = Query(24, le=168),
    wallet: Optional[str] = None,
    min_usdc: float = 0,
    db: Session = Depends(get_db),
):
    cutoff = datetime.utcnow() - timedelta(hours=hours)
    q = db.query(TradeDB).filter(TradeDB.timestamp >= cutoff)
    if wallet:
        q = q.filter(TradeDB.wallet_address == wallet.lower())
    if min_usdc:
        q = q.filter(TradeDB.usdc_amount >= min_usdc)
    trades = q.order_by(TradeDB.timestamp.desc()).limit(limit).all()
    return [_fmt_trade(t, db) for t in trades]


@router.get("/trades/live")
async def get_live_trades(db: Session = Depends(get_db)):
    """Trades in the last 2 hours."""
    cutoff = datetime.utcnow() - timedelta(hours=2)
    trades = (
        db.query(TradeDB)
        .filter(TradeDB.timestamp >= cutoff)
        .order_by(TradeDB.timestamp.desc())
        .limit(50)
        .all()
    )
    return [_fmt_trade(t, db) for t in trades]


@router.get("/wallet/{address}")
async def get_wallet(address: str, db: Session = Depends(get_db)):
    w = db.query(WalletDB).filter(WalletDB.address == address.lower()).first()
    if not w:
        raise HTTPException(status_code=404, detail="Wallet not found")
    trades = (
        db.query(TradeDB)
        .filter(TradeDB.wallet_address == address.lower())
        .order_by(TradeDB.timestamp.desc())
        .limit(100)
        .all()
    )
    return {
        "wallet": _fmt_wallet(w),
        "trades": [_fmt_trade(t, db) for t in trades],
    }


@router.post("/wallets/add")
async def add_custom_wallet(body: WalletIn, db: Session = Depends(get_db)):
    addr = body.address.lower()
    if not addr.startswith("0x") or len(addr) != 42:
        raise HTTPException(status_code=400, detail="Invalid Ethereum address")
    existing = db.query(WalletDB).filter(WalletDB.address == addr).first()
    if existing:
        existing.is_custom = True
        if body.label:
            existing.label = body.label
        db.commit()
        return {"success": True, "message": "Wallet already tracked, marked as custom"}
    db.add(WalletDB(
        address=addr,
        rank=9999,
        is_custom=True,
        label=body.label,
        last_updated=datetime.utcnow(),
    ))
    db.commit()
    return {"success": True, "message": f"Now tracking {addr}"}


@router.delete("/wallets/{address}")
async def remove_custom_wallet(address: str, db: Session = Depends(get_db)):
    w = db.query(WalletDB).filter(
        WalletDB.address == address.lower(),
        WalletDB.is_custom == True,
    ).first()
    if not w:
        raise HTTPException(status_code=404, detail="Custom wallet not found")
    db.delete(w)
    db.commit()
    return {"success": True}


@router.post("/alerts/subscribe")
async def subscribe_alerts(body: AlertIn, db: Session = Depends(get_db)):
    db.add(AlertConfigDB(
        phone_number=body.phone_number,
        min_trade_size=body.min_trade_size,
        min_wallet_rank=body.min_wallet_rank,
    ))
    db.commit()
    return {"success": True, "message": f"Alerts enabled for {body.phone_number}"}


@router.get("/alerts/configs")
async def get_alert_configs(db: Session = Depends(get_db)):
    rows = db.query(AlertConfigDB).filter(AlertConfigDB.active == True).all()
    return [
        {
            "id": r.id,
            "phone_number": r.phone_number,
            "min_trade_size": r.min_trade_size,
            "min_wallet_rank": r.min_wallet_rank,
        }
        for r in rows
    ]


@router.delete("/alerts/{alert_id}")
async def delete_alert(alert_id: int, db: Session = Depends(get_db)):
    row = db.query(AlertConfigDB).filter(AlertConfigDB.id == alert_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Not found")
    row.active = False
    db.commit()
    return {"success": True}


@router.get("/scanner/recent", dependencies=[Depends(require_subscription)])
async def get_scanner_trades(min_usdc: float = Query(500)):
    """
    Real-time large trades from ANY wallet on Polymarket — last 10 minutes.
    Results are cached from the background scanner (refreshes every 60s).
    """
    trades = get_scanner_cache()
    if min_usdc > 0:
        trades = [t for t in trades if t.get("usdc_amount", 0) >= min_usdc]
    return trades


@router.get("/parlay/suggest", dependencies=[Depends(require_subscription)])
async def get_parlay(db: Session = Depends(get_db)):
    """
    Build parlay suggestions from recent whale-backed BUY trades.

    Selects trades where:
      - Side is BUY (whale is going long)
      - Price 0.45–0.82 (meaningful individual probability, not coin flips or locks)
      - Market has NOT ended yet and resolves within 2 days
      - Still has at least ~20 min before resolution (time to place the trade)
      - Backed by the largest position sizes
    """
    import asyncio, httpx
    from ..services.scanner import get_cached as scanner_cache, _fetch_market_end_date

    # Gather candidates: tracked wallet trades (last 3h) + scanner trades
    cutoff = datetime.utcnow() - timedelta(hours=3)
    db_trades = (
        db.query(TradeDB)
        .filter(TradeDB.timestamp >= cutoff, TradeDB.side == "BUY")
        .order_by(TradeDB.usdc_amount.desc())
        .limit(200)
        .all()
    )

    candidates: list[dict] = []
    seen: set[str] = set()

    for t in db_trades:
        key = t.market_id or t.market_title[:40]
        if key in seen or not (0.45 <= (t.price or 0) <= 0.82):
            continue
        seen.add(key)
        w = db.query(WalletDB).filter(WalletDB.address == t.wallet_address).first()
        candidates.append({
            "id":           t.id,
            "market_id":    t.market_id,
            "market_title": t.market_title,
            "market_url":   t.market_url or "",
            "outcome":      t.outcome,
            "side":         t.side,
            "price":        t.price,
            "usdc_amount":  t.usdc_amount,
            "timestamp":    (t.timestamp.isoformat() + "Z") if t.timestamp else None,
            "wallet_address": t.wallet_address,
            "wallet_label": w.label if w else None,
            "wallet_rank":  w.rank if w else None,
            "wallet_profit": w.daily_profit if w else None,
            "score":        (t.usdc_amount or 0) * (1.0 / max(t.price or 0.5, 0.1)),
        })

    # Also pull from live scanner (any whale, not just tracked)
    for t in scanner_cache():
        if t.get("side") != "BUY":
            continue
        price = t.get("price", 0)
        if not (0.45 <= price <= 0.82):
            continue
        key = t.get("market_id") or t.get("market_title", "")[:40]
        if key in seen:
            continue
        seen.add(key)
        candidates.append({
            **t,
            "score": (t.get("usdc_amount", 0)) * (1.0 / max(price, 0.1)),
        })

    # ── Filter out markets that have ended or resolve too soon ────────────────
    # Fetch end dates for each unique market, drop ones ending in <20 min or >2 days.
    now = datetime.utcnow()
    min_buffer = now + timedelta(minutes=3)    # just exclude already-resolved games
    max_end    = now + timedelta(days=2)        # not weeks out

    unique_cids = list({c.get("market_id") for c in candidates if c.get("market_id")})

    async with httpx.AsyncClient(timeout=12) as client:
        end_dates: dict[str, object] = {}
        sem = asyncio.Semaphore(10)

        async def fetch_one(cid: str):
            async with sem:
                end_dates[cid] = await _fetch_market_end_date(cid, client)

        await asyncio.gather(*[fetch_one(cid) for cid in unique_cids[:60]])

    # Patterns for fast-resolving markets that make poor parlay legs (resolve in minutes)
    _bad_title = ("up or down", "updown", "5m", "1h-", "pm et", "am et")

    filtered: list[dict] = []
    for c in candidates:
        title_lc = (c.get("market_title") or "").lower()
        # Exclude ultra-short crypto/time-window markets entirely
        if any(p in title_lc for p in _bad_title):
            continue

        cid = c.get("market_id")
        end_dt = end_dates.get(cid) if cid else None

        if end_dt is not None:
            # Known end date: drop if already ended / ending too soon, or too far out
            if end_dt < min_buffer or end_dt > max_end:
                continue
            c["ends"] = end_dt.strftime("ends %b %-d, %-I:%M%p")
        # Unknown end date: keep it (the bad-title filter already removed the
        # fast-resolving crypto markets that were the main stale-game culprit)

        filtered.append(c)

    candidates = filtered

    # Sort by score (largest, most confident whale bets first)
    candidates.sort(key=lambda x: x.get("score", 0), reverse=True)

    def build_parlay(legs: list[dict]) -> dict:
        combined_prob = 1.0
        for leg in legs:
            combined_prob *= leg["price"]
        roll_multiplier = round(1.0 / combined_prob, 2)  # roll winnings through all legs
        additive_return = round(sum((1.0 / leg["price"] - 1) for leg in legs) * 100, 1)
        return {
            "legs":            legs,
            "n_legs":          len(legs),
            "combined_prob":   round(combined_prob * 100, 1),
            "roll_multiplier": roll_multiplier,
            "additive_return": additive_return,
            "label": {3: "Quick", 4: "Power", 5: "Mega"}.get(len(legs), "Custom"),
        }

    pool = candidates[:10]  # top 10 for selection
    parlays = []
    for n in [3, 4, 5]:
        if len(pool) >= n:
            parlays.append(build_parlay(pool[:n]))

    return parlays


@router.get("/whale-of-day")
async def whale_of_day(db: Session = Depends(get_db)):
    """FREE — biggest single trade in the last 24h, for the shareable graphic."""
    cutoff = datetime.utcnow() - timedelta(hours=24)
    t = (
        db.query(TradeDB)
        .filter(TradeDB.timestamp >= cutoff, TradeDB.usdc_amount > 0)
        .order_by(TradeDB.usdc_amount.desc())
        .first()
    )
    if not t:
        return {"available": False}
    w = db.query(WalletDB).filter(WalletDB.address == t.wallet_address).first()
    ret = round((1 / t.price - 1) * 100, 1) if t.price and 0 < t.price < 1 else None
    return {
        "available": True,
        "trader": (w.label if w and w.label else None) or f"Whale #{w.rank}" if w and w.rank else "Anon Whale",
        "trader_profit": (w.daily_profit if w else None),
        "market_title": t.market_title,
        "outcome": t.outcome,
        "side": t.side,
        "price": t.price,
        "usdc_amount": t.usdc_amount,
        "potential_return_pct": ret,
    }


@router.get("/stats")
async def get_stats(db: Session = Depends(get_db)):
    now = datetime.utcnow()
    return {
        "tracked_wallets": db.query(WalletDB).count(),
        "total_trades": db.query(TradeDB).count(),
        "trades_1h": db.query(TradeDB).filter(TradeDB.timestamp >= now - timedelta(hours=1)).count(),
        "trades_24h": db.query(TradeDB).filter(TradeDB.timestamp >= now - timedelta(hours=24)).count(),
        "poll_interval": settings.POLL_INTERVAL_SECONDS,
        "alerts_configured": bool(settings.TWILIO_ACCOUNT_SID),
        "billing_enabled": billing.billing_enabled(),
        "price_label": settings.SUBSCRIPTION_PRICE_LABEL,
    }


# ── Billing / subscriptions ──────────────────────────────────────────────────

class CheckoutIn(BaseModel):
    email: Optional[str] = None


@router.get("/billing/config")
async def billing_config():
    """Tell the frontend whether the paywall is active and the price."""
    return {
        "enabled": billing.billing_enabled(),
        "price_label": settings.SUBSCRIPTION_PRICE_LABEL,
    }


@router.post("/billing/checkout")
async def billing_checkout(body: CheckoutIn):
    if not billing.billing_enabled():
        raise HTTPException(status_code=400, detail="Billing not configured")
    url = billing.create_checkout_session(body.email or "")
    if not url:
        raise HTTPException(status_code=500, detail="Could not create checkout")
    return {"url": url}


@router.get("/billing/activate")
async def billing_activate(session_id: str):
    """Called after Stripe redirect — verifies payment, returns access token."""
    result = billing.activate_from_session(session_id)
    if not result:
        raise HTTPException(status_code=400, detail="Payment not verified")
    return result


@router.get("/billing/status")
async def billing_status(x_access_token: Optional[str] = Header(None)):
    if not billing.billing_enabled():
        return {"active": True, "billing_enabled": False}
    return {"active": billing.is_active_token(x_access_token or ""), "billing_enabled": True}


@router.post("/billing/webhook")
async def billing_webhook(request: Request, stripe_signature: Optional[str] = Header(None)):
    payload = await request.body()
    billing.handle_webhook(payload, stripe_signature or "")
    return {"received": True}


@router.get("/billing/grant")
async def billing_grant(key: str, email: str, db: Session = Depends(get_db)):
    """Owner-only: grant comp premium access. Returns a one-tap unlock URL."""
    import secrets as _secrets
    from ..models.database import SubscriberDB
    if not settings.ADMIN_KEY or key != settings.ADMIN_KEY:
        raise HTTPException(status_code=403, detail="forbidden")

    sub = db.query(SubscriberDB).filter(SubscriberDB.email == email).first()
    if not sub:
        sub = SubscriberDB(
            email=email,
            stripe_customer_id="comp",
            stripe_subscription_id=f"comp_{_secrets.token_hex(6)}",
            access_token=_secrets.token_urlsafe(24),
            status="active",
            created_at=datetime.utcnow(),
        )
        db.add(sub)
    else:
        sub.status = "active"
        if not sub.access_token:
            sub.access_token = _secrets.token_urlsafe(24)
    db.commit()
    return {
        "email": email,
        "access_token": sub.access_token,
        "unlock_url": f"{settings.APP_URL}/?access={sub.access_token}",
    }
