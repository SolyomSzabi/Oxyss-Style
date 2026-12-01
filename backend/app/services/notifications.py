"""Outgoing email. Failures are logged by appointment id only, never with addresses."""

import logging
from email.message import EmailMessage
from typing import Any, Protocol

import aiosmtplib

from app.config import Settings
from app.services.email_templates import BODIES, PHONE_LINES, SUBJECTS
from app.services.schedule import SHOP_TZ

logger = logging.getLogger(__name__)

SMTP_TIMEOUT_SECONDS = 15
SMTPS_PORT = 465


class Mailer(Protocol):
    async def send(self, msg: EmailMessage) -> None: ...


class NullMailer:
    """Used when email is not configured: drops messages."""

    async def send(self, msg: EmailMessage) -> None:
        return None


class SmtpMailer:
    def __init__(self, settings: Settings) -> None:
        self._host = settings.email_host
        self._port = settings.email_port
        self._username = settings.email_username
        self._password = (
            settings.email_password.get_secret_value() if settings.email_password else None
        )

    async def send(self, msg: EmailMessage) -> None:
        implicit_tls = self._port == SMTPS_PORT
        await aiosmtplib.send(
            msg,
            hostname=self._host,
            port=self._port,
            username=self._username,
            password=self._password,
            use_tls=implicit_tls,
            start_tls=not implicit_tls,
            timeout=SMTP_TIMEOUT_SECONDS,
        )


def build_confirmation(doc: dict[str, Any], *, sender: str, shop_phone: str | None) -> EmailMessage:
    lang = doc["lang"]
    start = doc["start"].astimezone(SHOP_TZ)
    phone_line = PHONE_LINES[lang].format(phone=shop_phone) if shop_phone else ""
    msg = EmailMessage()
    msg["Subject"] = SUBJECTS[lang]
    msg["From"] = sender
    msg["To"] = doc["customer_email"]
    msg.set_content(
        BODIES[lang].format(
            service=doc["service_name"][lang],
            barber=doc["barber_name"],
            date=start.strftime("%d.%m.%Y"),
            time=start.strftime("%H:%M"),
            price=f"{doc['price_minor'] / 100:.2f}",
            phone_line=phone_line,
        )
    )
    return msg


async def send_booking_confirmation(
    mailer: Mailer, doc: dict[str, Any], settings: Settings
) -> None:
    """Background task. Never raises: a mail problem must not undo a stored booking."""
    try:
        if not doc.get("customer_email") or not settings.email_from:
            return
        msg = build_confirmation(doc, sender=settings.email_from, shop_phone=settings.shop_phone)
        await mailer.send(msg)
    except Exception as exc:
        # Never log addresses or names; the exception type is enough to start debugging.
        logger.error(
            "booking confirmation email failed for appointment %s (%s)",
            doc.get("_id"),
            type(exc).__name__,
        )
