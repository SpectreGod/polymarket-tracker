"""
Stripe subscription billing.

Flow:
  1. Frontend calls POST /api/billing/checkout {email}
     → creates a Stripe Checkout Session (subscription mode), returns the URL
  2. User pays on Stripe's hosted page
  3. Stripe redirects back to APP_URL/?session_id={CHECKOUT_SESSION_ID}
  4. Frontend calls GET /api/billing/activate?session_id=...
     → verifies the session is paid, stores subscriber + access_token, returns token
  5. Frontend stores access_token in localStorage; premium API calls send it as
     header X-Access-Token. Backend checks it against the subscribers table.
  6. Webhook (optional) handles cancellations.

If STRIPE_SECRET_KEY is not set, billing is DISABLED and all premium endpoints
stay free — so the site keeps working until you add your keys.
"""

import secrets
import logging
from datetime import datetime
from typing import Optional

from ..core.config import settings
from ..models.database import SessionLocal, SubscriberDB

logger = logging.getLogger(__name__)


def billing_enabled() -> bool:
    return bool(settings.STRIPE_SECRET_KEY and settings.STRIPE_PRICE_ID)


def _stripe():
    import stripe
    stripe.api_key = settings.STRIPE_SECRET_KEY
    return stripe


def create_checkout_session(email: str) -> Optional[str]:
    """Create a subscription Checkout Session, return its hosted URL."""
    if not billing_enabled():
        return None
    stripe = _stripe()
    session = stripe.checkout.Session.create(
        mode="subscription",
        line_items=[{"price": settings.STRIPE_PRICE_ID, "quantity": 1}],
        customer_email=email or None,
        success_url=f"{settings.APP_URL}/?session_id={{CHECKOUT_SESSION_ID}}",
        cancel_url=f"{settings.APP_URL}/?canceled=1",
        allow_promotion_codes=True,
    )
    return session.url


def activate_from_session(session_id: str) -> Optional[dict]:
    """
    Verify a completed Checkout Session and provision the subscriber.
    Returns {email, access_token} on success.
    """
    if not billing_enabled():
        return None
    stripe = _stripe()
    try:
        session = stripe.checkout.Session.retrieve(session_id)
    except Exception as e:
        logger.warning("activate: bad session %s: %s", session_id, e)
        return None

    if session.get("payment_status") != "paid" and session.get("status") != "complete":
        return None

    email = (session.get("customer_details") or {}).get("email") or session.get("customer_email") or ""
    customer_id = session.get("customer")
    subscription_id = session.get("subscription")

    db = SessionLocal()
    try:
        # Reuse existing subscriber row for this subscription if present
        sub = db.query(SubscriberDB).filter(
            SubscriberDB.stripe_subscription_id == subscription_id
        ).first()
        if not sub:
            sub = SubscriberDB(
                email=email,
                stripe_customer_id=customer_id,
                stripe_subscription_id=subscription_id,
                access_token=secrets.token_urlsafe(24),
                status="active",
                created_at=datetime.utcnow(),
            )
            db.add(sub)
        else:
            sub.status = "active"
            if not sub.access_token:
                sub.access_token = secrets.token_urlsafe(24)
        db.commit()
        logger.info("Subscriber activated: %s", email)
        return {"email": email, "access_token": sub.access_token}
    finally:
        db.close()


def is_active_token(token: str) -> bool:
    """Check whether an access token belongs to an active subscriber."""
    if not token:
        return False
    db = SessionLocal()
    try:
        sub = db.query(SubscriberDB).filter(
            SubscriberDB.access_token == token,
            SubscriberDB.status == "active",
        ).first()
        return sub is not None
    finally:
        db.close()


def handle_webhook(payload: bytes, sig_header: str) -> bool:
    """Process Stripe webhook events (subscription cancellations)."""
    if not billing_enabled():
        return False
    stripe = _stripe()
    try:
        if settings.STRIPE_WEBHOOK_SECRET:
            event = stripe.Webhook.construct_event(
                payload, sig_header, settings.STRIPE_WEBHOOK_SECRET
            )
        else:
            import json
            event = json.loads(payload)
    except Exception as e:
        logger.warning("webhook verify failed: %s", e)
        return False

    etype = event.get("type", "")
    obj = event.get("data", {}).get("object", {})

    if etype in ("customer.subscription.deleted", "customer.subscription.canceled"):
        sub_id = obj.get("id")
        db = SessionLocal()
        try:
            sub = db.query(SubscriberDB).filter(
                SubscriberDB.stripe_subscription_id == sub_id
            ).first()
            if sub:
                sub.status = "canceled"
                db.commit()
                logger.info("Subscription canceled: %s", sub.email)
        finally:
            db.close()
    return True
