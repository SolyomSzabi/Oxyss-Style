"""When a barber can be booked: breaks, blocks and existing appointments.

Appointments are read from the `appointments` collection, which the booking module
writes as {barber_id, start, end, status} with start/end as UTC datetimes.
"""

import calendar
import dataclasses
from datetime import date, datetime, timedelta
from typing import Any

from bson import ObjectId
from pymongo.asynchronous.database import AsyncDatabase

from app.models.availability import BlockCreate, BreakCreate
from app.services import barbers as barber_service
from app.services import catalog
from app.services.catalog import Offer
from app.services.clock import utcnow
from app.services.schedule import (
    BOOKING_HORIZON_DAYS,
    SHOP_TZ,
    Interval,
    Slot,
    compute_slots,
    day_bounds,
    is_bookable_day,
    local,
    shop_today,
    staff_move_slot,
)

# Statuses that occupy a slot; the double-booking index in app/db.py is built from this list.
BUSY_STATUSES = ["pending", "confirmed", "completed", "no_show"]


class OfferNotFoundError(Exception):
    """The barber is unknown or inactive, or doesn't offer the service."""


# --- breaks -------------------------------------------------------------------------


async def create_break(db: AsyncDatabase, data: BreakCreate) -> dict[str, Any]:
    if await barber_service.get_barber(db, data.barber_id, active_only=False) is None:
        raise OfferNotFoundError(f"barber not found: {data.barber_id}")
    doc = {
        "barber_id": data.barber_id,
        "start": local(data.date, data.start_time),
        "end": local(data.date, data.end_time),
        "title": data.title,
        "created_at": utcnow(),
    }
    result = await db.barber_breaks.insert_one(doc)
    return {**doc, "_id": result.inserted_id}


async def delete_break(db: AsyncDatabase, break_id: str, *, barber_id: str | None = None) -> bool:
    """Delete a break. With barber_id only that barber's break matches (a colleague's
    break counts as not found); None matches any (admin, CLI). Owner decision: a barber may
    delete any break of their own, including one an admin created for them."""
    if not ObjectId.is_valid(break_id):
        return False
    query: dict[str, Any] = {"_id": ObjectId(break_id)}
    if barber_id is not None:
        query["barber_id"] = barber_id
    return (await db.barber_breaks.delete_one(query)).deleted_count == 1


async def list_breaks(
    db: AsyncDatabase, barber_id: str | None, since: datetime, until: datetime | None = None
) -> list[dict[str, Any]]:
    """Breaks ending after `since` (and, with `until`, starting before it)."""
    query: dict[str, Any] = {"end": {"$gt": since}}
    if until is not None:
        query["start"] = {"$lt": until}
    if barber_id is not None:
        query["barber_id"] = barber_id
    cursor = db.barber_breaks.find(query).sort("start")
    return await cursor.to_list(length=None)


# --- blocks -------------------------------------------------------------------------


async def create_block(db: AsyncDatabase, data: BlockCreate) -> dict[str, Any]:
    if data.barber_id and not await barber_service.get_barber(
        db, data.barber_id, active_only=False
    ):
        raise OfferNotFoundError(f"barber not found: {data.barber_id}")
    if data.service_id and not await catalog.get_service(db, data.service_id, active_only=False):
        raise OfferNotFoundError(f"service not found: {data.service_id}")
    doc = {
        # ISO date strings sort and compare correctly, and BSON has no date-only type.
        "start_date": data.start_date.isoformat(),
        "end_date": data.end_date.isoformat(),
        "barber_id": data.barber_id,
        "service_id": data.service_id,
        "category": data.category.value if data.category else None,
        "reason": data.reason,
        "created_at": utcnow(),
    }
    result = await db.service_blocks.insert_one(doc)
    return {**doc, "_id": result.inserted_id}


async def delete_block(db: AsyncDatabase, block_id: str, *, barber_id: str | None = None) -> bool:
    """Delete a block. With barber_id only that barber's own block matches; shop-wide and
    colleagues' blocks count as not found. None matches any (admin, CLI). Owner decision: a
    barber may delete any block for their own barber_id, including one an admin created."""
    if not ObjectId.is_valid(block_id):
        return False
    query: dict[str, Any] = {"_id": ObjectId(block_id)}
    if barber_id is not None:
        query["barber_id"] = barber_id
    return (await db.service_blocks.delete_one(query)).deleted_count == 1


async def list_blocks(db: AsyncDatabase, since: date) -> list[dict[str, Any]]:
    cursor = db.service_blocks.find({"end_date": {"$gte": since.isoformat()}}).sort("start_date")
    return await cursor.to_list(length=None)


def block_applies(block: dict[str, Any], barber_id: str, service: dict[str, Any]) -> bool:
    """Whether a block covers this barber and service; unset block fields match all."""
    return (
        block.get("barber_id") in (None, barber_id)
        and block.get("service_id") in (None, service["_id"])
        and block.get("category") in (None, service["category"])
    )


# --- availability -------------------------------------------------------------------


async def get_day_slots(
    db: AsyncDatabase,
    barber_id: str,
    service_id: str,
    day: date,
    now: datetime,
    duration: int | None = None,
) -> tuple[Offer, list[Slot]]:
    """Slots of a day. `duration` (minutes) shortens the offer's duration, never lengthens."""
    offer = await _get_offer(db, barber_id, service_id)
    if duration is not None and duration < offer.duration_minutes:
        offer = dataclasses.replace(offer, duration_minutes=duration)
    if not is_bookable_day(day, now):  # also keeps far dates away from datetime overflow
        return offer, []
    start, end = day_bounds(day)
    if day in await _blocked_days(db, barber_id, offer.service, day, day):
        return offer, []
    busy = await _busy(db, barber_id, start, end)
    return offer, _slots(offer, day, busy, now)


async def get_available_dates(
    db: AsyncDatabase, barber_id: str, service_id: str, year: int, month: int, now: datetime
) -> list[date]:
    """Days of the month with at least one free slot. Three queries for the whole month."""
    offer = await _get_offer(db, barber_id, service_id)
    first = date(year, month, 1)
    last = date(year, month, calendar.monthrange(year, month)[1])
    today = shop_today(now)
    if last < today or first > today + timedelta(days=BOOKING_HORIZON_DAYS):
        return []  # the whole month is outside the booking window
    blocked = await _blocked_days(db, barber_id, offer.service, first, last)
    busy = await _busy(db, barber_id, day_bounds(first)[0], day_bounds(last)[1])

    days = (first + timedelta(days=i) for i in range((last - first).days + 1))
    return [
        day
        for day in days
        if day not in blocked and any(s.available for s in _slots(offer, day, busy, now))
    ]


async def find_free_slot(
    db: AsyncDatabase,
    barber_id: str,
    service_id: str,
    start: datetime,
    now: datetime,
    duration: int | None = None,
) -> tuple[Offer, Slot] | None:
    """The free slot starting exactly at `start`, or None. Bookings must go through this.

    The returned offer carries the effective duration (shortened when `duration` is given).
    """
    day = start.astimezone(SHOP_TZ).date()
    offer, slots = await get_day_slots(db, barber_id, service_id, day, now, duration)
    for slot in slots:
        if slot.available and slot.start == start:
            return offer, slot
    return None


async def find_staff_slot(
    db: AsyncDatabase,
    barber_id: str,
    service: dict[str, Any],
    start: datetime,
    duration_minutes: int,
    now: datetime,
    *,
    exclude_id: ObjectId | None = None,
) -> Slot | None:
    """Where staff may put an existing appointment (see schedule.staff_move_slot).

    Blocked days refuse like for customers; `exclude_id` is the appointment being moved,
    which does not count as busy. The offer is not looked up here: the booking keeps its
    duration and price.
    """
    day = start.astimezone(SHOP_TZ).date()
    if day in await _blocked_days(db, barber_id, service, day, day):
        return None
    duration = timedelta(minutes=duration_minutes)
    window_start, window_end = day_bounds(day)
    busy = await _busy(db, barber_id, window_start, window_end, exclude_id=exclude_id)
    return staff_move_slot(
        day,
        start,
        duration,
        busy,
        now,
        after_hours=service.get("after_hours_price_minor") is not None,
    )


def slot_price_minor(offer: Offer, slot: Slot) -> int:
    if slot.after_hours:
        return offer.service["after_hours_price_minor"]
    return offer.price_minor


def _slots(offer: Offer, day: date, busy: list[Interval], now: datetime) -> list[Slot]:
    return compute_slots(
        day,
        timedelta(minutes=offer.duration_minutes),
        busy,
        now,
        after_hours=offer.service.get("after_hours_price_minor") is not None,
    )


async def _get_offer(db: AsyncDatabase, barber_id: str, service_id: str) -> Offer:
    if await barber_service.get_barber(db, barber_id) is None:
        raise OfferNotFoundError(f"barber not found: {barber_id}")
    offer = await catalog.get_offer(db, barber_id, service_id)
    if offer is None:
        raise OfferNotFoundError(f"{barber_id} does not offer {service_id}")
    return offer


async def _busy(
    db: AsyncDatabase,
    barber_id: str,
    start: datetime,
    end: datetime,
    *,
    exclude_id: ObjectId | None = None,
) -> list[Interval]:
    """Appointments and breaks of the barber overlapping [start, end). `exclude_id` leaves
    out one appointment (the one being moved, which may overlap its own old time)."""
    overlap = {"barber_id": barber_id, "start": {"$lt": end}, "end": {"$gt": start}}
    projection = {"start": 1, "end": 1}
    query: dict[str, Any] = {**overlap, "status": {"$in": BUSY_STATUSES}}
    if exclude_id is not None:
        query["_id"] = {"$ne": exclude_id}
    appointments = await db.appointments.find(query, projection).to_list(length=None)
    breaks = await db.barber_breaks.find(overlap, projection).to_list(length=None)
    return [(doc["start"], doc["end"]) for doc in appointments + breaks]


async def _blocked_days(
    db: AsyncDatabase, barber_id: str, service: dict[str, Any], first: date, last: date
) -> set[date]:
    blocks = await db.service_blocks.find(
        {"start_date": {"$lte": last.isoformat()}, "end_date": {"$gte": first.isoformat()}}
    ).to_list(length=None)
    days: set[date] = set()
    for block in blocks:
        if not block_applies(block, barber_id, service):
            continue
        day = max(first, date.fromisoformat(block["start_date"]))
        end = min(last, date.fromisoformat(block["end_date"]))
        while day <= end:
            days.add(day)
            day += timedelta(days=1)
    return days
