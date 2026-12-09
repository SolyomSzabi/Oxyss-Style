"""Creating, listing and updating appointments."""

import re
from dataclasses import dataclass, field
from datetime import UTC, datetime, time, timedelta
from typing import Any

from bson import ObjectId
from bson.errors import InvalidId
from pymongo import ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.models.appointments import (
    AppointmentCreate,
    AppointmentMove,
    AppointmentUpdate,
    BarberBookingCreate,
    Source,
    Status,
    normalize_phone,
    service_ids_of,
)
from app.services import availability, barbers, catalog
from app.services.locks import BookingBusyError, barber_day_lock
from app.services.schedule import SHOP_TZ, local

__all__ = [
    "BookingBusyError",
    "DurationTooLongError",
    "ErasureResult",
    "MoveLimitError",
    "NotAllowedError",
    "create_booking",
    "erase_customer_data",
    "list_appointments",
    "move_appointment",
    "purge_customer_data",
    "update_appointment",
]

# Owner decisions, easy to change.
ONLINE_BOOKING_STATUS = Status.CONFIRMED  # Status.PENDING would require barber approval

_TRANSITIONS: dict[Status, set[Status]] = {
    Status.PENDING: {Status.CONFIRMED, Status.CANCELLED},
    Status.CONFIRMED: {Status.COMPLETED, Status.NO_SHOW, Status.CANCELLED},
    Status.COMPLETED: set(),
    Status.NO_SHOW: set(),
    Status.CANCELLED: set(),
}


class SlotUnavailableError(Exception):
    """The requested start time can't be booked (taken, closed, off-grid, past, ...)."""


class DurationTooLongError(ValueError):
    """A manual booking asked for more minutes than the barber's offer (maps to 422)."""


class InvalidTransitionError(Exception):
    """The requested status or duration change is not allowed."""


class NotAllowedError(Exception):
    """A barber tried to change a colleague's appointment (maps to 403)."""


class MoveLimitError(Exception):
    """The appointment was moved too often lately (maps to 429); each move emails the customer."""


# One customer must not get a flood of emails because one booking is dragged around.
MAX_MOVES_PER_WINDOW = 5
MOVE_WINDOW = timedelta(hours=1)
MOVES_KEPT = 20


def _recent_moves(doc: dict[str, Any], now: datetime) -> int:
    cutoff = now - MOVE_WINDOW
    return sum(1 for move in doc.get("moves", []) if move["at"] >= cutoff)


class AppointmentNotFoundError(Exception):
    pass


async def create_booking(
    db: AsyncDatabase,
    data: AppointmentCreate | BarberBookingCreate,
    now: datetime,
    *,
    source: Source,
    created_by: str | None = None,
) -> dict[str, Any]:
    """Book a slot. Raises OfferNotFoundError, SlotUnavailableError, BookingBusyError and
    DurationTooLongError. created_by is the account id of the barber who booked manually."""
    hour, minute = (int(part) for part in data.time.split(":"))
    start = local(data.date, time(hour, minute))
    duration = data.duration_minutes if isinstance(data, BarberBookingCreate) else None

    async with barber_day_lock(db, data.barber_id, data.date):
        # The full bundle first, so a too long manual duration is told apart from a taken slot.
        bundle = await availability.get_bundle(db, data.barber_id, data.service_ids)
        if duration is not None and duration > bundle.duration_minutes:
            raise DurationTooLongError("duration can only be shortened")
        found = await availability.find_free_slot(db, data.barber_id, bundle, start, now, duration)
        if found is None:
            raise SlotUnavailableError(f"{data.barber_id} {start.isoformat()}")
        bundle, slot = found
        barber = await barbers.get_barber(db, data.barber_id)
        if barber is None:  # deactivated between the slot check and now
            raise availability.OfferNotFoundError(data.barber_id)
        start_utc = start.astimezone(UTC)
        doc = {
            "barber_id": data.barber_id,
            "service_id": bundle.service_ids[0],
            "service_ids": bundle.service_ids,
            "start": start_utc,
            "end": start_utc + timedelta(minutes=bundle.duration_minutes),
            "status": (
                ONLINE_BOOKING_STATUS if source == Source.ONLINE else Status.CONFIRMED
            ).value,
            "after_hours": slot.after_hours,
            "price_minor": availability.slot_price_minor(bundle, slot),
            "duration_minutes": bundle.duration_minutes,
            "service_name": bundle.name,
            "barber_name": barber["name"],
            "customer_name": data.customer_name,
            "customer_phone": data.customer_phone,
            "customer_email": data.customer_email,
            "note": data.note,
            "lang": data.lang.value,
            "source": source.value,
            "created_by": created_by,
            "created_at": now,
            "updated_at": now,
        }
        try:
            result = await db.appointments.insert_one(doc)
        except DuplicateKeyError as exc:
            raise SlotUnavailableError(f"{data.barber_id} {start.isoformat()}") from exc
    return {**doc, "_id": result.inserted_id}


async def list_appointments(
    db: AsyncDatabase,
    barber_id: str | None,
    start: datetime,
    end: datetime,
    status: Status | None = None,
) -> list[dict[str, Any]]:
    """Appointments (of one barber, or of all when barber_id is None) starting in
    [start, end), oldest first."""
    query: dict[str, Any] = {"start": {"$gte": start, "$lt": end}}
    if barber_id is not None:
        query["barber_id"] = barber_id
    if status is not None:
        query["status"] = status.value
    return await db.appointments.find(query).sort("start").to_list(length=None)


async def update_appointment(
    db: AsyncDatabase,
    appointment_id: str,
    data: AppointmentUpdate,
    now: datetime,
    *,
    acting_barber_id: str | None,
) -> dict[str, Any]:
    """Change status or shorten an appointment.

    acting_barber_id is the logged-in barber, who may only change their own
    appointments (they may see colleagues' ones, but not change them). None means an
    admin or the CLI. It is required so every caller decides explicitly.
    """
    try:
        oid = ObjectId(appointment_id)
    except (InvalidId, TypeError) as exc:
        raise AppointmentNotFoundError(appointment_id) from exc
    doc = await db.appointments.find_one({"_id": oid})
    if doc is None:
        raise AppointmentNotFoundError(appointment_id)
    if acting_barber_id is not None and doc["barber_id"] != acting_barber_id:
        raise NotAllowedError(appointment_id)

    current = Status(doc["status"])
    changes: dict[str, Any] = {"updated_at": now}

    if data.status is not None and data.status != current:
        if data.status not in _TRANSITIONS[current]:
            raise InvalidTransitionError(f"{current.value} -> {data.status.value}")
        if data.status in (Status.COMPLETED, Status.NO_SHOW) and doc["start"] > now:
            raise InvalidTransitionError("appointment has not started yet")
        changes["status"] = data.status.value

    if data.duration_minutes is not None and data.duration_minutes != doc["duration_minutes"]:
        if current not in (Status.PENDING, Status.CONFIRMED):
            raise InvalidTransitionError(f"cannot change a {current.value} appointment")
        if data.duration_minutes > doc["duration_minutes"]:
            raise InvalidTransitionError("duration can only be shortened")
        changes["duration_minutes"] = data.duration_minutes
        changes["end"] = doc["start"] + timedelta(minutes=data.duration_minutes)

    # Compare-and-set on the state we validated against, so concurrent updates can't
    # slip through (e.g. un-cancelling, or shortening an appointment that was just moved).
    updated = await db.appointments.find_one_and_update(
        {
            "_id": oid,
            "status": doc["status"],
            "duration_minutes": doc["duration_minutes"],
            "start": doc["start"],
            "barber_id": doc["barber_id"],
        },
        {"$set": changes},
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise InvalidTransitionError("appointment was changed concurrently")
    return updated


def _local_start(doc: dict[str, Any]) -> datetime:
    start = doc["start"]
    return (start.replace(tzinfo=UTC) if start.tzinfo is None else start).astimezone(SHOP_TZ)


async def move_appointment(
    db: AsyncDatabase,
    appointment_id: str,
    data: AppointmentMove,
    now: datetime,
    *,
    acting_barber_id: str | None,
    moved_by: str,
) -> dict[str, Any]:
    """Move an upcoming appointment to another time and/or barber (staff drag-and-drop).

    A barber (acting_barber_id set) may only move their own appointment within their own
    column; None means an admin or the CLI, who may also move it to a colleague who offers
    every booked service. Duration and price stay as booked. `moved_by` is the account id,
    kept for the audit trail. Raises AppointmentNotFoundError, NotAllowedError (403),
    InvalidTransitionError (409, e.g. stale `expected`), availability.OfferNotFoundError
    (404), SlotUnavailableError and BookingBusyError (409).
    """
    try:
        oid = ObjectId(appointment_id)
    except (InvalidId, TypeError) as exc:
        raise AppointmentNotFoundError(appointment_id) from exc
    doc = await db.appointments.find_one({"_id": oid})
    if doc is None:
        raise AppointmentNotFoundError(appointment_id)
    target, expected = data.target, data.expected
    if acting_barber_id is not None and (
        doc["barber_id"] != acting_barber_id or target.barber_id != acting_barber_id
    ):
        raise NotAllowedError(appointment_id)

    current = _local_start(doc)
    if (
        doc["barber_id"] != expected.barber_id
        or current.date() != expected.date
        or current.strftime("%H:%M") != expected.time
    ):
        raise InvalidTransitionError("appointment is no longer where you saw it")
    if doc["status"] not in (Status.PENDING.value, Status.CONFIRMED.value):
        raise InvalidTransitionError(f"cannot move a {doc['status']} appointment")
    if doc["start"] <= now:
        raise InvalidTransitionError("appointment has already started")
    if _recent_moves(doc, now) >= MAX_MOVES_PER_WINDOW:
        raise MoveLimitError(appointment_id)

    if await barbers.get_barber(db, target.barber_id) is None:
        raise availability.OfferNotFoundError(target.barber_id)
    service_ids = service_ids_of(doc)
    if target.barber_id != doc["barber_id"] and await db.barber_services.count_documents(
        {"barber_id": target.barber_id, "service_id": {"$in": service_ids}}
    ) != len(service_ids):
        raise availability.OfferNotFoundError(f"{target.barber_id} does not offer the services")

    hour, minute = (int(part) for part in target.time.split(":"))
    start = local(target.date, time(hour, minute))
    async with barber_day_lock(db, target.barber_id, target.date):
        services = []
        for service_id in service_ids:
            service = await catalog.get_service(db, service_id, active_only=False)
            if service is None:
                raise availability.OfferNotFoundError(service_id)
            services.append(service)
        slot = await availability.find_staff_slot(
            db, target.barber_id, services, start, doc["duration_minutes"], now, exclude_id=oid
        )
        if slot is None:
            raise SlotUnavailableError(f"{target.barber_id} {start.isoformat()}")
        target_barber = await barbers.get_barber(db, target.barber_id)
        if target_barber is None:  # deactivated while we were checking
            raise availability.OfferNotFoundError(target.barber_id)
        start_utc = start.astimezone(UTC)
        changes = {
            "barber_id": target.barber_id,
            "barber_name": target_barber["name"],
            "start": start_utc,
            "end": start_utc + timedelta(minutes=doc["duration_minutes"]),
            "after_hours": slot.after_hours,
            "updated_at": now,
            "moved_by": moved_by,
            "moved_at": now,
        }
        # Audit trail of where it came from, capped; never part of a response.
        entry = {
            "barber_id": doc["barber_id"],
            "start": doc["start"],
            "moved_by": moved_by,
            "at": now,
        }
        # The limit is part of the filter, so it is checked in the same atomic step as the
        # update: two machines moving the same booking (even under different locks) cannot
        # both slip under it. The pre-check above only answers early.
        recent = {
            "$size": {
                "$filter": {
                    "input": {"$ifNull": ["$moves", []]},
                    "cond": {"$gte": ["$$this.at", now - MOVE_WINDOW]},
                }
            }
        }
        # Compare-and-set on what we validated against: of two moves of the same
        # appointment only one applies, and a shortening or status change that raced us
        # makes this one fail.
        try:
            updated = await db.appointments.find_one_and_update(
                {
                    "_id": oid,
                    "status": doc["status"],
                    "barber_id": doc["barber_id"],
                    "start": doc["start"],
                    "duration_minutes": doc["duration_minutes"],
                    "$expr": {"$lt": [recent, MAX_MOVES_PER_WINDOW]},
                },
                {
                    "$set": changes,
                    "$push": {"moves": {"$each": [entry], "$slice": -MOVES_KEPT}},
                },
                return_document=ReturnDocument.AFTER,
            )
        except DuplicateKeyError as exc:
            raise SlotUnavailableError(f"{target.barber_id} {start.isoformat()}") from exc
    if updated is None:
        current = await db.appointments.find_one({"_id": oid})
        if current is not None and _recent_moves(current, now) >= MAX_MOVES_PER_WINDOW:
            raise MoveLimitError(appointment_id)
        raise InvalidTransitionError("appointment was changed concurrently")
    return updated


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


MAX_CUSTOMER_SUGGESTIONS = 8
# Typed without accents, "peter" still finds "Péter" and "stefan" finds "Ștefan".
_LOOSE_LETTERS = {
    "a": "aáâăä",
    "e": "eé",
    "i": "iíî",
    "o": "oóöő",
    "u": "uúüű",
    "s": "sșş",
    "t": "tțţ",
}


def _loose_pattern(text: str) -> str:
    parts = []
    for char in text.lower():
        letters = _LOOSE_LETTERS.get(char)
        parts.append(f"[{letters}]" if letters else re.escape(char))
    return "".join(parts)


async def find_customers(
    db: AsyncDatabase, text: str, limit: int = MAX_CUSTOMER_SUGGESTIONS
) -> list[dict[str, Any]]:
    """Earlier customers whose name (or phone, when digits are typed) contains `text`.

    One row per name and phone, the most recent visit first. The email (and the language
    its emails go out in) come from the newest booking that has one. Anonymized
    appointments are never matched. A full scan of the appointments is fine at this shop's
    size (a few thousand).
    """
    conditions: list[dict[str, Any]] = [
        {"customer_name": {"$regex": _loose_pattern(text.strip()), "$options": "i"}}
    ]
    digits = re.sub(r"\D", "", text)
    if len(digits) >= 3:
        conditions.append({"customer_phone": {"$regex": re.escape(digits)}})
    pipeline: list[dict[str, Any]] = [
        {
            "$match": {
                "anonymized_at": {"$exists": False},
                "customer_phone": {"$type": "string", "$ne": ""},
                "$or": conditions,
            }
        },
        {"$sort": {"start": -1}},
        {
            "$group": {
                "_id": {"name": {"$toLower": "$customer_name"}, "phone": "$customer_phone"},
                "name": {"$first": "$customer_name"},
                "phone": {"$first": "$customer_phone"},
                "contacts": {"$push": {"email": "$customer_email", "lang": "$lang"}},
                "last": {"$first": "$start"},
            }
        },
        {"$sort": {"last": -1}},
        {"$limit": limit},
    ]
    rows = await (await db.appointments.aggregate(pipeline)).to_list()
    suggestions = []
    for row in rows:
        contact = next((c for c in row["contacts"] if c.get("email")), row["contacts"][0])
        suggestions.append(
            {
                "name": row["name"],
                "phone": row["phone"],
                "email": contact.get("email"),
                "lang": contact.get("lang") or "ro",
            }
        )
    return suggestions
