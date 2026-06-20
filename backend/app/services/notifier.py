import logging
from ..core.config import settings
from ..models.database import WalletDB, TradeDB

logger = logging.getLogger(__name__)


def _format_message(wallet: WalletDB, trade: dict) -> str:
    emoji = "📈" if trade["side"] == "BUY" else "📉"
    profit_str = f"+${wallet.daily_profit:,.0f}/30d" if wallet.daily_profit > 0 else "tracking"
    rank_label = f"{wallet.label} (#{wallet.rank})" if wallet.label else f"Wallet #{wallet.rank}"
    win_pct = (1.0 / trade["price"] - 1.0) * 100 if trade["price"] > 0 else 0

    action = f"{'BUY' if trade['side'] == 'BUY' else 'SELL'} {trade['outcome']}"
    lines = [
        f"🐋 {rank_label} JUST TRADED",
        f"",
        f"{emoji} {action} @ ${trade['price']:.3f}",
        f"📊 {trade['market_title'][:65]}",
        f"💰 ${trade['usdc_amount']:,.0f} USDC — Win pays +{win_pct:.0f}%",
        f"🏆 Trader PnL: {profit_str}",
        f"",
        f"▶ COPY NOW:",
        f"{trade.get('market_url') or 'polymarket.com'}",
        f"→ Tap {trade['outcome']}, enter $ amount, confirm",
        f"",
        f"Fast — price moves fast after whales act.",
    ]
    return "\n".join(lines)


async def send_trade_alert(wallet: WalletDB, trade: dict):
    message = _format_message(wallet, trade)

    if not settings.TWILIO_ACCOUNT_SID:
        logger.info("Twilio not configured — would have sent:\n%s", message)
        return

    try:
        from twilio.rest import Client
        client = Client(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN)

        sent = False

        # WhatsApp (preferred — richer + free for outbound via sandbox)
        if settings.TWILIO_FROM_WHATSAPP and settings.ALERT_TO_WHATSAPP:
            try:
                to = settings.ALERT_TO_WHATSAPP
                if not to.startswith("whatsapp:"):
                    to = f"whatsapp:{to}"
                msg = client.messages.create(
                    body=message,
                    from_=settings.TWILIO_FROM_WHATSAPP,
                    to=to,
                )
                logger.info("WhatsApp alert sent: %s", msg.sid)
                sent = True
            except Exception as e:
                logger.warning("WhatsApp send failed, trying SMS: %s", e)

        # SMS fallback
        if not sent and settings.TWILIO_FROM_NUMBER and settings.ALERT_TO_NUMBER:
            msg = client.messages.create(
                body=message,
                from_=settings.TWILIO_FROM_NUMBER,
                to=settings.ALERT_TO_NUMBER,
            )
            logger.info("SMS alert sent: %s", msg.sid)

    except Exception as e:
        logger.error("Alert send failed: %s", e)
