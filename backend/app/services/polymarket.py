"""
Polymarket data layer.

Confirmed working public APIs:
  gamma-api.polymarket.com/markets  — market metadata, slugs, prices
  clob.polymarket.com/book          — live order book per token
  data-api.polymarket.com/activity?user={addr} — per-user trade history

Leaderboard discovery:
  Requires Alchemy Polygon RPC (ALCHEMY_API_KEY in env) to query
  exchange contract events and find top traders.
  Without a key, users can manually add wallet addresses via the UI.
"""

import httpx
import asyncio
import logging
import time as _time
from datetime import datetime, timezone
from typing import Optional

logger = logging.getLogger(__name__)

GAMMA_API = "https://gamma-api.polymarket.com"
CLOB_API  = "https://clob.polymarket.com"
DATA_API  = "https://data-api.polymarket.com"

# Polymarket CLOB Exchange contract on Polygon
CLOB_EXCHANGE = "0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E"

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json",
    "Origin": "https://polymarket.com",
    "Referer": "https://polymarket.com/",
}

# ── Per-wallet trade history ───────────────────────────────────────────────────

async def fetch_wallet_trades(address: str, limit: int = 50) -> list[dict]:
    """
    Fetch trade activity for a wallet.

    Uses data-api.polymarket.com/activity — returns rich trade data with
    market titles, slugs, outcomes, USDC amounts. No auth required.

    Activity types returned by API:
      BUY, SELL  — EOA wallets placing orders via Polymarket UI
      TRADE      — proxy wallet contracts settling ERC-1155 trades
      REWARD, MERGE, REDEEM, SPLIT — filtered out (not copy-tradeable)
    """
    async with httpx.AsyncClient(headers=HEADERS, timeout=30) as client:
        try:
            resp = await client.get(
                f"{DATA_API}/activity",
                params={"user": address.lower(), "limit": limit},
            )
            if resp.status_code == 200:
                data = resp.json()
                if isinstance(data, list):
                    return [t for t in data if t.get("type") in ("BUY", "SELL", "TRADE")]
        except Exception as e:
            logger.warning("data-api/activity for %s: %s", address[:10], e)
    return []


def normalise_activity_trade(raw: dict, wallet_address: str) -> Optional[dict]:
    """
    Convert a data-api activity row into our internal trade schema.

    Activity schema keys (confirmed):
      proxyWallet, timestamp, conditionId, type, size, usdcSize,
      transactionHash, price, asset, side, outcomeIndex, title,
      slug, icon, eventSlug, outcome, name, pseudonym
    """
    tx_hash = raw.get("transactionHash") or ""
    if not tx_hash:
        return None

    # Use txhash as unique ID (it's the on-chain settlement tx)
    tid = tx_hash

    trade_type = raw.get("type", "").upper()
    if trade_type not in ("BUY", "SELL", "TRADE"):
        return None

    condition_id = raw.get("conditionId") or raw.get("asset") or ""
    market_title = raw.get("title") or "Unknown Market"
    # slug is the specific market; eventSlug is the parent event (may group many markets).
    # Use slug first so the link opens the exact trade, not a generic event page.
    event_slug   = raw.get("slug") or raw.get("eventSlug") or ""
    # /us/event/ is what the Polymarket iOS app registers as a Universal Link.
    # /event/ redirects to the App Store instead of opening in-app.
    market_url   = f"https://polymarket.com/us/event/{event_slug}" if event_slug else "https://polymarket.com/us"

    # YES / NO from outcomeIndex: 0 = YES, 1 = NO
    outcome_idx = raw.get("outcomeIndex", 0)
    outcome_raw = str(raw.get("outcome", "")).lower()
    if outcome_raw in ("yes", "1", "true"):
        outcome = "YES"
    elif outcome_raw in ("no", "0", "false"):
        outcome = "NO"
    else:
        outcome = "YES" if outcome_idx == 0 else "NO"

    # For "TRADE" type, side comes from the side field; BUY/SELL map directly
    side_raw = raw.get("side", "").upper()
    if trade_type == "TRADE":
        side = side_raw if side_raw in ("BUY", "SELL") else "BUY"
    else:
        side = trade_type  # "BUY" or "SELL"
    size  = _float(raw.get("size") or 0)
    price = _float(raw.get("price") or 0)
    usdc  = _float(raw.get("usdcSize") or 0) or size * price

    ts_raw = raw.get("timestamp")
    if ts_raw:
        timestamp = datetime.fromtimestamp(float(ts_raw), tz=timezone.utc).replace(tzinfo=None)
    else:
        timestamp = datetime.utcnow()

    return {
        "id":            tid,
        "wallet_address": wallet_address.lower(),
        "market_id":     condition_id,
        "market_title":  market_title[:500],
        "outcome":       outcome,
        "side":          side,
        "size":          size,
        "price":         price,
        "usdc_amount":   usdc,
        "timestamp":     timestamp,
        "notified":      False,
        "market_url":    market_url,
    }


# ── Leaderboard via Alchemy Polygon RPC ───────────────────────────────────────


async def fetch_leaderboard_from_rpc(alchemy_key: str, limit: int = 50) -> list[dict]:
    """
    Build a leaderboard using Alchemy's alchemy_getAssetTransfers API.

    Steps:
      1. Get recent ERC-1155 transfers TO the CLOB exchange (these are traders filling orders)
      2. Collect unique proxy wallet addresses by trade frequency
      3. For each top address, fetch their activity from data-api to compute 24h PnL
    """
    rpc_url = f"https://polygon-mainnet.g.alchemy.com/v2/{alchemy_key}"
    from collections import Counter

    trade_cnt: Counter = Counter()
    page_key = None
    pages_fetched = 0

    # Only scan last 7 days (~302,400 blocks on Polygon at 2s/block)
    # This ensures the leaderboard reflects RECENT active traders
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(rpc_url, json={
            "jsonrpc": "2.0", "method": "eth_blockNumber", "params": [], "id": 1
        })
        latest_block = int(resp.json().get("result", "0x0"), 16)
        from_block_7d = hex(max(0, latest_block - 302_400))  # ~7 days back

        # Paginate through recent transfers (up to 10 pages = 1000 transfers)
        while pages_fetched < 10:
            params: dict = {
                "fromBlock": from_block_7d,
                "toBlock":   "latest",
                "toAddress": CLOB_EXCHANGE,
                "category":  ["erc1155"],
                "maxCount":  "0x64",  # 100 per page
                "withMetadata": False,
                "order":     "desc",  # newest first
            }
            if page_key:
                params["pageKey"] = page_key

            resp = await client.post(rpc_url, json={
                "jsonrpc": "2.0", "id": 1,
                "method":  "alchemy_getAssetTransfers",
                "params":  [params],
            })
            result  = resp.json().get("result", {})
            transfers = result.get("transfers", [])

            for t in transfers:
                addr = t.get("from", "").lower()
                if addr and addr not in ("0x0000000000000000000000000000000000000000",):
                    trade_cnt[addr] += 1

            page_key = result.get("pageKey")
            pages_fetched += 1
            if not page_key or not transfers:
                break
            await asyncio.sleep(0.15)

    logger.info("Leaderboard: found %d unique traders from %d pages", len(trade_cnt), pages_fetched)

    # Take top addresses by trade frequency, then enrich with activity data
    candidates = [addr for addr, _ in trade_cnt.most_common(limit * 2)]

    leaderboard = []
    for addr in candidates[:limit]:
        try:
            trades = await fetch_wallet_trades(addr, limit=50)
            daily_pnl = _compute_daily_pnl(trades)
            leaderboard.append({
                "address":     addr,
                "profit":      daily_pnl,
                "volume":      _compute_volume(trades),
                "trade_count": trade_cnt[addr],
            })
            await asyncio.sleep(0.3)
        except Exception as e:
            logger.debug("Leaderboard enrich %s: %s", addr[:10], e)
            leaderboard.append({
                "address": addr, "profit": 0,
                "volume": 0, "trade_count": trade_cnt[addr],
            })

    # Sort: by profit first; use trade_count as tiebreaker (active traders = interesting)
    leaderboard.sort(key=lambda x: (x["profit"], x["trade_count"]), reverse=True)
    return leaderboard[:limit]


def _compute_daily_pnl(trades: list[dict]) -> float:
    """Rough 24h realized PnL: SELL proceeds − BUY costs from last 24h of trades."""
    from datetime import datetime, timedelta
    cutoff = datetime.utcnow() - timedelta(hours=24)
    total = 0.0
    for t in trades:
        ts_raw = t.get("timestamp")
        if ts_raw:
            try:
                ts = datetime.fromtimestamp(float(ts_raw))
                if ts < cutoff:
                    continue
            except Exception:
                pass
        usdc = _float(t.get("usdcSize") or 0)
        side = (t.get("side") or t.get("type") or "").upper()
        if side in ("SELL",):
            total += usdc
        elif side in ("BUY",):
            total -= usdc
        # TRADE type: use side field already normalised
    return total


def _compute_volume(trades: list[dict]) -> float:
    return sum(_float(t.get("usdcSize") or 0) for t in trades)


# ── Leaderboard scraped from Polymarket Next.js page data ─────────────────────

_LB_BUILD_ID: str = ""
_LB_BUILD_TS:  float = 0.0
BUILD_TTL = 3600  # re-fetch buildId every hour


async def _get_build_id(client: httpx.AsyncClient) -> str:
    global _LB_BUILD_ID, _LB_BUILD_TS
    import re, time as t
    if _LB_BUILD_ID and t.time() - _LB_BUILD_TS < BUILD_TTL:
        return _LB_BUILD_ID
    r = await client.get("https://polymarket.com/leaderboard", timeout=15)
    m = re.search(r'"buildId":"([^"]+)"', r.text)
    if m:
        _LB_BUILD_ID = m.group(1)
        _LB_BUILD_TS = t.time()
    return _LB_BUILD_ID


async def fetch_leaderboard(limit: int = 50) -> list[dict]:
    """
    Primary: scrape the real Polymarket leaderboard from the Next.js page data.
    This gives exact PnL figures for the top 20 wallets per time window.
    Falls back to Alchemy RPC discovery for wallets 21+.
    """
    results: list[dict] = []

    async with httpx.AsyncClient(headers=HEADERS, timeout=20, follow_redirects=True) as client:
        try:
            build_id = await _get_build_id(client)
            if not build_id:
                raise ValueError("could not get buildId")

            url = f"https://polymarket.com/_next/data/{build_id}/leaderboard/overall/monthly/profit.json"
            r = await client.get(url)
            data = r.json()
            queries = data.get("pageProps", {}).get("dehydratedState", {}).get("queries", [])

            for q in queries:
                key = q.get("queryKey", [])
                if "profit" not in key:
                    continue
                entries = q.get("state", {}).get("data", [])
                if not isinstance(entries, list):
                    continue
                for e in entries:
                    addr = (e.get("proxyWallet") or "").lower()
                    if not addr.startswith("0x"):
                        continue
                    pnl  = _float(e.get("pnl") or e.get("profit") or 0)
                    name = e.get("pseudonym") or e.get("name") or ""
                    results.append({
                        "address":     addr,
                        "profit":      pnl,
                        "label":       name,
                        "volume":      _float(e.get("volume") or 0),
                        "trade_count": int(e.get("numTrades") or 0),
                    })
                break  # only need the profit-sorted query

            if results:
                logger.info("Leaderboard: %d wallets from Polymarket page (top PnL: $%,.0f)",
                            len(results), results[0]["profit"] if results else 0)

        except Exception as e:
            logger.warning("Polymarket page leaderboard failed: %s", e)

    # Fill remaining slots from Alchemy on-chain discovery
    from ..core.config import settings
    if len(results) < limit and settings.ALCHEMY_API_KEY:
        try:
            known = {r["address"] for r in results}
            rpc_results = await fetch_leaderboard_from_rpc(settings.ALCHEMY_API_KEY, limit)
            for w in rpc_results:
                if w["address"] not in known:
                    results.append(w)
                    known.add(w["address"])
                if len(results) >= limit:
                    break
        except Exception as e:
            logger.warning("Alchemy fallback failed: %s", e)

    return results[:limit]


# ── Market metadata (for richer display) ─────────────────────────────────────

_market_cache: dict[str, dict] = {}
_market_ts: dict[str, float]   = {}
MARKET_TTL = 300


async def fetch_market(condition_id: str) -> Optional[dict]:
    now = _time.time()
    if condition_id in _market_cache and now - _market_ts.get(condition_id, 0) < MARKET_TTL:
        return _market_cache[condition_id]

    async with httpx.AsyncClient(headers=HEADERS, timeout=20) as client:
        try:
            resp = await client.get(
                f"{GAMMA_API}/markets",
                params={"condition_ids": condition_id, "limit": 1},
            )
            if resp.status_code == 200:
                body = resp.json()
                rows = body if isinstance(body, list) else body.get("markets", [])
                if rows:
                    _market_cache[condition_id] = rows[0]
                    _market_ts[condition_id] = now
                    return rows[0]
        except Exception as e:
            logger.debug("Gamma market fetch %s: %s", condition_id[:16], e)

        try:
            resp = await client.get(f"{CLOB_API}/markets/{condition_id}")
            if resp.status_code == 200:
                mkt = resp.json()
                _market_cache[condition_id] = mkt
                _market_ts[condition_id] = now
                return mkt
        except Exception:
            pass

    return None


# ── Helpers ───────────────────────────────────────────────────────────────────

def extract_address(row: dict) -> Optional[str]:
    for key in ("address", "userAddress", "proxy_wallet", "maker_address", "proxyWallet"):
        val = row.get(key, "")
        if isinstance(val, str) and val.startswith("0x") and len(val) >= 20:
            return val.lower()
    return None


def extract_profit(row: dict) -> float:
    for key in ("profit", "pnl", "dailyProfit", "daily_profit", "netProfit"):
        v = row.get(key)
        if v is not None:
            return _float(v)
    return 0.0


def _float(v) -> float:
    try:
        return float(v)
    except (TypeError, ValueError):
        return 0.0
