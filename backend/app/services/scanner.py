"""
Real-time whale scanner.

Every 30 seconds:
  1. Fetch latest 500 global trades from data-api.polymarket.com/trades
  2. Filter to last 15 minutes, bet size >= threshold
  3. Look up market end dates (Gamma API, cached) and drop markets > 2 days out
  4. Sort by bet size, cache for frontend
"""

import asyncio
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

import httpx

from .polymarket import DATA_API, GAMMA_API, HEADERS, _float, _market_cache, _market_ts
MARKET_CACHE_TTL = 300
import time as _time

logger = logging.getLogger(__name__)

SCAN_INTERVAL    = 30    # seconds between polls
WINDOW_MINUTES   = 15    # only show trades from last N minutes
MAX_DAYS_OUT     = 2     # skip markets resolving more than N days from now
MIN_USDC_DEFAULT = 100

_cache: list[dict] = []


def get_cached() -> list[dict]:
    return _cache


async def start_scanner():
    logger.info("Whale scanner started (every %ds, %d-min window, ≤%d days out)",
                SCAN_INTERVAL, WINDOW_MINUTES, MAX_DAYS_OUT)
    while True:
        try:
            await _scan(MIN_USDC_DEFAULT)
        except Exception as e:
            logger.error("Scanner error: %s", e, exc_info=True)
        await asyncio.sleep(SCAN_INTERVAL)


async def _fetch_market_end_date(condition_id: str, client: httpx.AsyncClient) -> Optional[datetime]:
    """Return the market's end date as a UTC datetime, or None if unknown."""
    now = _time.time()
    if condition_id in _market_cache:
        if now - _market_ts.get(condition_id, 0) < MARKET_CACHE_TTL:
            mkt = _market_cache[condition_id]
            return _parse_end_date(mkt)

    try:
        resp = await client.get(
            f"{GAMMA_API}/markets",
            params={"condition_ids": condition_id, "limit": 1},
            timeout=8,
        )
        if resp.status_code == 200:
            rows = resp.json()
            if isinstance(rows, list) and rows:
                mkt = rows[0]
                _market_cache[condition_id] = mkt
                _market_ts[condition_id] = now
                return _parse_end_date(mkt)
    except Exception:
        pass
    return None


def _parse_end_date(mkt: dict) -> Optional[datetime]:
    for key in ("endDate", "endDateIso", "end_date"):
        raw = mkt.get(key)
        if raw:
            try:
                s = str(raw).replace("Z", "+00:00")
                return datetime.fromisoformat(s).replace(tzinfo=None)
            except Exception:
                pass
    return None


async def _scan(min_usdc: float):
    global _cache

    async with httpx.AsyncClient(headers=HEADERS, timeout=20) as client:
        resp = await client.get(f"{DATA_API}/trades", params={"limit": 500})
        if resp.status_code != 200:
            logger.warning("Scanner: /trades returned %d", resp.status_code)
            return
        rows = resp.json()

    if not isinstance(rows, list):
        return

    now_utc = datetime.utcnow()
    cutoff  = now_utc - timedelta(minutes=WINDOW_MINUTES)
    max_end = now_utc + timedelta(days=MAX_DAYS_OUT)

    # ── 1. First pass: filter by time and size ─────────────────────────────
    candidates = []
    for raw in rows:
        ts_raw = raw.get("timestamp")
        try:
            ts = datetime.utcfromtimestamp(float(ts_raw))
        except Exception:
            continue
        if ts < cutoff:
            continue

        size  = _float(raw.get("size") or 0)
        price = _float(raw.get("price") or 0)
        usdc  = size * price
        if usdc < min_usdc:
            continue

        candidates.append((raw, ts, usdc))

    if not candidates:
        logger.debug("Scanner: no trades >=$%d in last %dm", int(min_usdc), WINDOW_MINUTES)
        _cache = []
        return

    # ── 2. Batch-fetch end dates for unique condition IDs ──────────────────
    unique_cids = list({r[0].get("conditionId", "") for r in candidates if r[0].get("conditionId")})

    async with httpx.AsyncClient(headers=HEADERS, timeout=15) as client:
        end_dates: dict[str, Optional[datetime]] = {}
        # Fetch in parallel, but cap at 30 concurrent to avoid hammering Gamma
        sem = asyncio.Semaphore(10)

        async def fetch_one(cid: str):
            async with sem:
                end_dates[cid] = await _fetch_market_end_date(cid, client)

        await asyncio.gather(*[fetch_one(cid) for cid in unique_cids[:80]])

    # ── 3. Build final list, applying end-date filter ──────────────────────
    found: list[dict] = []
    for raw, ts, usdc in candidates:
        cid = raw.get("conditionId") or ""
        end_dt = end_dates.get(cid)

        # Skip if end date is known and > MAX_DAYS_OUT from now
        if end_dt is not None and end_dt > max_end:
            continue

        addr = (raw.get("proxyWallet") or "").lower()
        side = str(raw.get("side") or "").upper()
        if side not in ("BUY", "SELL"):
            side = "BUY"

        outcome_raw = str(raw.get("outcome") or "").lower()
        outcome_idx = raw.get("outcomeIndex", 0)
        outcome = "YES" if outcome_raw == "yes" or (outcome_raw not in ("no",) and outcome_idx == 0) else "NO"

        # Use market-level slug (not eventSlug) so the app opens to the exact market,
        # not the parent event page which may have many unrelated markets.
        market_slug = raw.get("slug") or raw.get("eventSlug") or ""
        market_url  = f"https://polymarket.com/us/event/{market_slug}" if market_slug else ""
        title      = raw.get("title") or "Unknown Market"
        name       = raw.get("pseudonym") or raw.get("name") or ""
        price      = _float(raw.get("price") or 0)
        size       = _float(raw.get("size") or 0)
        ret        = round((1 / price - 1) * 100, 1) if 0 < price < 1 else None
        trade_id   = raw.get("transactionHash") or f"{addr}-{raw.get('timestamp')}-{size}"

        # Append "Z" so JavaScript parses as UTC, not local time
        ts_str = ts.isoformat() + "Z"

        # Human-readable end date for display
        ends_str = end_dt.strftime("ends %b %-d") if end_dt else None

        found.append({
            "id":                   trade_id,
            "wallet_address":       addr,
            "wallet_label":         name or None,
            "wallet_rank":          None,
            "wallet_daily_profit":  None,
            "market_id":            cid,
            "market_title":         title[:500],
            "outcome":              outcome,
            "side":                 side,
            "size":                 size,
            "price":                price,
            "usdc_amount":          usdc,
            "timestamp":            ts_str,
            "market_url":           market_url,
            "potential_return_pct": ret,
            "ends":                 ends_str,
            "is_scanner":           True,
        })

    found.sort(key=lambda x: x["usdc_amount"], reverse=True)
    _cache = found

    if found:
        logger.info("Scanner: %d trades (≤%dd out), top $%,.0f — %s",
                    len(found), MAX_DAYS_OUT, found[0]["usdc_amount"], found[0]["market_title"][:40])
    else:
        logger.debug("Scanner: 0 trades passed end-date filter")
