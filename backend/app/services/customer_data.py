"""Deleting customers' personal data: on schedule (retention) and on request (GDPR)."""

from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any

from pymongo.asynchronous.database import AsyncDatabase

from app.models.appointments import Status, normalize_phone


async def purge_customer_data(
    db: AsyncDatabase, now: datetime, retention_days: int, *, dry_run: bool = False
) -> int:
    """Erase contact details of appointments that ended more than `retention_days` ago.

    Barber, service, times, status and price stay for statistics. Idempotent: already
    anonymized appointments are skipped. Returns how many were (or, dry run, would be) changed.
    """
    query = {
        "end": {"$lt": now - timedelta(days=retention_days)},
        "anonymized_at": {"$exists": False},
    }
    if dry_run:
        return await db.appointments.count_documents(query)
    result = await db.appointments.update_many(query, {"$set": _anonymized(now)})
    return result.modified_count


@dataclass(frozen=True)
class ErasureResult:
    anonymized: int  # appointments whose contact details were erased
    cancelled: int  # of those, upcoming ones that were also cancelled
    # Addresses stored on the matched appointments, so the caller can also clean the mailbox.
    # Personal data: use it, never print or log it.
    emails: tuple[str, ...] = field(default=(), repr=False)


async def erase_customer_data(
    db: AsyncDatabase,
    now: datetime,
    *,
    phone: str | None = None,
    email: str | None = None,
    dry_run: bool = False,
) -> ErasureResult:
    """GDPR erasure on request: anonymize every appointment of one customer.

    Matches by phone (normalized like bookings) or email. Upcoming bookings are also
    cancelled, since nobody could be contacted about them any more.
    """
    match: list[dict[str, Any]] = []
    if phone:
        match.append({"customer_phone": normalize_phone(phone)})
    if email:
        match.append({"customer_email": email.strip().lower()})
    if not match:
        raise ValueError("give a phone number or an email address")
    query = {"$or": match, "anonymized_at": {"$exists": False}}
    upcoming = {
        **query,
        "start": {"$gt": now},
        "status": {"$in": [Status.PENDING.value, Status.CONFIRMED.value]},
    }

    emails = sorted(
        {e.strip().lower() for e in await db.appointments.distinct("customer_email", query) if e}
    )
    if dry_run:
        return ErasureResult(
            anonymized=await db.appointments.count_documents(query),
            cancelled=await db.appointments.count_documents(upcoming),
            emails=tuple(emails),
        )
    cancelled = await db.appointments.update_many(
        upcoming, {"$set": {"status": Status.CANCELLED.value, "updated_at": now}}
    )
    anonymized = await db.appointments.update_many(query, {"$set": _anonymized(now)})
    return ErasureResult(
        anonymized=anonymized.modified_count,
        cancelled=cancelled.modified_count,
        emails=tuple(emails),
    )


def _anonymized(now: datetime) -> dict[str, Any]:
    """The fields that hold personal data, emptied. Used by purge and erasure alike."""
    return {
        "customer_name": "",
        "customer_phone": None,
        "customer_email": None,
        "note": None,
        "anonymized_at": now,
        "updated_at": now,
    }
