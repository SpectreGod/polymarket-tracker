"""
Polymarket CLOB API authentication.

The CLOB uses a two-tier auth scheme:
  L1: EIP-712 typed-data signature (ClobAuthDomain) → POST /auth/api-key → API credentials
  L2: HMAC-SHA256 per-request signature using the derived API key secret

A throwaway wallet is auto-generated (no funds needed). Its private key is
persisted to .poly_wallet_key so it survives restarts.
"""

import os
import time
import hmac
import hashlib
import base64
import json
import secrets
import logging
from typing import Optional

import httpx
from eth_account import Account

logger = logging.getLogger(__name__)

CLOB_API  = "https://clob.polymarket.com"
_KEY_FILE = ".poly_wallet_key"

_credentials: Optional[dict] = None
_cred_ts: float = 0.0
CRED_TTL = 82_000  # ~23 h


# ── Wallet management ─────────────────────────────────────────────────────────

def _load_or_create_key() -> str:
    env_key = os.environ.get("POLY_PRIVATE_KEY", "")
    if env_key and env_key.startswith("0x") and len(env_key) == 66:
        return env_key
    if os.path.exists(_KEY_FILE):
        key = open(_KEY_FILE).read().strip()
        if key.startswith("0x") and len(key) == 66:
            return key
    key = "0x" + secrets.token_hex(32)
    open(_KEY_FILE, "w").write(key)
    logger.info("Generated ephemeral Polymarket wallet: %s", Account.from_key(key).address)
    return key


_PRIVATE_KEY = _load_or_create_key()
_ACCOUNT     = Account.from_key(_PRIVATE_KEY)


# ── EIP-712 typed-data signing ────────────────────────────────────────────────

_CLOB_AUTH_DOMAIN = {
    "name":    "ClobAuthDomain",
    "version": "1.0",
    "chainId": 137,         # Polygon
}

def _build_eip712_payload(timestamp: str) -> dict:
    """Build the EIP-712 structured data matching Polymarket's ClobAuth type."""
    return {
        "types": {
            "EIP712Domain": [
                {"name": "name",    "type": "string"},
                {"name": "version", "type": "string"},
                {"name": "chainId", "type": "uint256"},
            ],
            "ClobAuth": [
                {"name": "address",   "type": "string"},
                {"name": "timestamp", "type": "string"},
                {"name": "nonce",     "type": "int64"},
                {"name": "message",   "type": "string"},
            ],
        },
        "primaryType": "ClobAuth",
        "domain":      _CLOB_AUTH_DOMAIN,
        "message": {
            "address":   _ACCOUNT.address,
            "timestamp": timestamp,
            "nonce":     0,
            "message":   "This message attests that I control the given wallet",
        },
    }


def _l1_headers() -> dict:
    ts = str(int(time.time() * 1000))
    payload = _build_eip712_payload(ts)

    try:
        signed = _ACCOUNT.sign_typed_data(full_message=payload)
    except Exception as e:
        # eth_account API changed across versions
        try:
            from eth_account.messages import encode_defunct
            # Fallback: sign a simple nonce string
            msg = encode_defunct(text=ts)
            signed = _ACCOUNT.sign_message(msg)
            logger.debug("EIP-712 unavailable, using personal_sign fallback")
        except Exception as e2:
            logger.error("Signing failed: %s / %s", e, e2)
            raise

    return {
        "POLY_ADDRESS":   _ACCOUNT.address,
        "POLY_SIGNATURE": signed.signature.hex(),
        "POLY_TIMESTAMP": ts,
        "POLY_NONCE":     "0",
        "Content-Type":   "application/json",
    }


# ── Credential lifecycle ──────────────────────────────────────────────────────

async def get_credentials() -> dict:
    global _credentials, _cred_ts
    if _credentials and (time.time() - _cred_ts) < CRED_TTL:
        return _credentials

    headers = _l1_headers()
    logger.debug("Requesting CLOB API credentials for %s", _ACCOUNT.address)

    async with httpx.AsyncClient(timeout=20) as client:
        try:
            resp = await client.post(f"{CLOB_API}/auth/api-key", headers=headers)
            data = resp.json()
        except Exception as e:
            logger.error("CLOB auth HTTP error: %s", e)
            return {}

    if "apiKey" not in data:
        logger.warning("CLOB auth failed — response: %s", str(data)[:300])
        return {}

    _credentials = data
    _cred_ts = time.time()
    logger.info("CLOB credentials obtained (wallet: %s)", _ACCOUNT.address[:10])
    return data


# ── L2 per-request signing ────────────────────────────────────────────────────

def _l2_headers(method: str, path: str, body: str = "") -> dict:
    if not _credentials:
        return {}
    ts  = str(int(time.time() * 1000))
    msg = ts + method.upper() + path + body
    sig = base64.b64encode(
        hmac.new(_credentials["secret"].encode(), msg.encode(), hashlib.sha256).digest()
    ).decode()
    return {
        "POLY_API_KEY":    _credentials["apiKey"],
        "POLY_SIGNATURE":  sig,
        "POLY_TIMESTAMP":  ts,
        "POLY_PASSPHRASE": _credentials["passphrase"],
    }


# ── Public helper ─────────────────────────────────────────────────────────────

async def clob_get(path: str, params: dict) -> Optional[dict]:
    """Authenticated GET against the CLOB API. Returns None on failure."""
    creds = await get_credentials()
    if not creds:
        return None

    headers = _l2_headers("GET", path)
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.get(f"{CLOB_API}{path}", params=params, headers=headers)

    if resp.status_code == 200:
        return resp.json()

    if resp.status_code in (401, 403):
        global _cred_ts
        _cred_ts = 0.0
        logger.warning("CLOB 401/403 on %s — will re-auth next call", path)

    logger.debug("CLOB GET %s → %s: %s", path, resp.status_code, resp.text[:200])
    return None
