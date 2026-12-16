"""Outgoing email. Failures are logged by appointment id only, never with addresses."""

import logging
from datetime import UTC, timedelta
from email.message import EmailMessage
from typing import Any, Protocol

import aiosmtplib
from pymongo.asynchronous.database import AsyncDatabase

from app.config import Settings
from app.models.appointments import Source
from app.services import email_quota
from app.services.clock import utcnow
from app.services.email_templates import (
    CHANGE_SUBJECTS,
    SUBJECTS,
    Booking,
    render_html,
    render_ics,
    render_text,
)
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


def _price(minor: int) -> str:
    """'80' for whole amounts, '80.50' otherwise."""
    return str(minor // 100) if minor % 100 == 0 else f"{minor / 100:.2f}"


def _build(
    doc: dict[str, Any], *, changed: bool, sender: str, shop_phone: str | None
) -> EmailMessage:
    """One booking email in the booking's language: text, HTML and a calendar event.
    Only shop data goes into it."""
    lang = doc["lang"]
    start = doc["start"].astimezone(SHOP_TZ)
    duration = doc.get("duration_minutes")
    end = doc.get("end") or doc["start"] + timedelta(minutes=duration or 30)
    booking = Booking(
        lang=lang,
        start=start,
        service=doc["service_name"][lang],
        several_services=len(doc.get("service_ids") or ()) > 1,
        barber=doc["barber_name"],
        duration_minutes=duration,
        price=_price(doc["price_minor"]),
        after_hours=bool(doc.get("after_hours")),
        phone=shop_phone,
        changed=changed,
    )
    msg = EmailMessage()
    msg["Subject"] = (CHANGE_SUBJECTS if changed else SUBJECTS)[lang]
    msg["From"] = sender
    msg["To"] = doc["customer_email"]
    # Lets the mailbox cleanup (services/mailbox.py) recognise emails this app sent.
    msg["X-Oxyss-Mail"] = "booking"
    msg.set_content(render_text(booking))
    msg.add_alternative(render_html(booking), subtype="html")
    ics = render_ics(
        booking,
        uid=str(doc.get("_id") or start.isoformat()),
        end_utc=end.astimezone(UTC),
        now_utc=utcnow().astimezone(UTC),
    )
    msg.add_attachment(ics, subtype="calendar", filename="oxyss.ics", params={"method": "PUBLISH"})
    return msg


def build_confirmation(doc: dict[str, Any], *, sender: str, shop_phone: str | None) -> EmailMessage:
    return _build(doc, changed=False, sender=sender, shop_phone=shop_phone)


def build_change(doc: dict[str, Any], *, sender: str, shop_phone: str | None) -> EmailMessage:
    """The "your appointment has been changed" email, with the new details."""
    return _build(doc, changed=True, sender=sender, shop_phone=shop_phone)


async def _send_within_quota(
    mailer: Mailer,
    db: AsyncDatabase,
    doc: dict[str, Any],
    settings: Settings,
    msg: EmailMessage,
    *,
    staff: bool,
) -> None:
    """Reserve a daily slot first; over a limit the email is dropped (logged, no retry)."""
    blocked = await email_quota.reserve(db, settings, doc["customer_email"], utcnow(), staff=staff)
    if blocked is not None:
        logger.warning(
            "email skipped for appointment %s: %s daily limit reached", doc.get("_id"), blocked
        )
        return
    await mailer.send(msg)


async def send_booking_confirmation(
    mailer: Mailer, doc: dict[str, Any], settings: Settings, db: AsyncDatabase
) -> None:
    """Background task. Never raises: a mail problem must not undo a stored booking."""
    try:
        if not doc.get("customer_email") or not settings.email_from:
            return
        msg = build_confirmation(doc, sender=settings.email_from, shop_phone=settings.shop_phone)
        staff = doc.get("source") == Source.BARBER.value  # a manual booking by staff
        await _send_within_quota(mailer, db, doc, settings, msg, staff=staff)
    except Exception as exc:
        # Never log addresses or names; the exception type is enough to start debugging.
        logger.error(
            "booking confirmation email failed for appointment %s (%s)",
            doc.get("_id"),
            type(exc).__name__,
        )


async def send_booking_change(
    mailer: Mailer, doc: dict[str, Any], settings: Settings, db: AsyncDatabase
) -> None:
    """Background task after staff moved an appointment. Never raises. Sends nothing without
    a customer address, once the customer's data was erased, or without a sender."""
    try:
        if not doc.get("customer_email") or doc.get("anonymized_at") or not settings.email_from:
            return
        msg = build_change(doc, sender=settings.email_from, shop_phone=settings.shop_phone)
        await _send_within_quota(mailer, db, doc, settings, msg, staff=True)
    except Exception as exc:
        logger.error(
            "booking change email failed for appointment %s (%s)",
            doc.get("_id"),
            type(exc).__name__,
        )
