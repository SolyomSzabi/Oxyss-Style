from fastapi import Request
from pymongo import ASCENDING, AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase

from app.config import Settings
from app.services import login_attempts
from app.services.availability import BUSY_STATUSES


def create_client(settings: Settings) -> AsyncMongoClient:
    # timeoutMS must stay well below the booking lock lease (locks.LOCK_LEASE, 15 s): a
    # stalled operation has to fail before the lock can expire and be taken by another
    # request, or two overlapping bookings could both be inserted.
    return AsyncMongoClient(settings.mongo_url.get_secret_value(), tz_aware=True, timeoutMS=5000)


_SLOT_INDEX = "uniq_barber_slot"


async def _ensure_slot_index(db: AsyncDatabase) -> None:
    """Create the double-booking index; rebuild it if the busy statuses changed.

    MongoDB refuses to create an index under an existing name with other options, so a
    database built before `no_show` existed needs the old index dropped first.
    """
    wanted = {"status": {"$in": BUSY_STATUSES}}
    existing = await db.appointments.index_information()
    current = existing.get(_SLOT_INDEX)
    if current is not None and current.get("partialFilterExpression") != wanted:
        await db.appointments.drop_index(_SLOT_INDEX)
    await db.appointments.create_index(
        [("barber_id", ASCENDING), ("start", ASCENDING)],
        unique=True,
        partialFilterExpression=wanted,
        name=_SLOT_INDEX,
    )


async def ensure_indexes(db: AsyncDatabase) -> None:
    """Create the indexes the app relies on. Safe to run on every startup."""
    # Blocks double booking at the database level. Cancelled appointments are
    # excluded so their slot can be booked again.
    await _ensure_slot_index(db)
    await db.appointments.create_index(
        [("barber_id", ASCENDING), ("start", ASCENDING)], name="appointments_by_barber"
    )
    # Booking locks are released explicitly; the TTL only cleans up crashed holders.
    await db.booking_locks.create_index("expires_at", expireAfterSeconds=0, name="locks_ttl")
    await db.barber_accounts.create_index("username", unique=True, name="uniq_username")
    # Every barber has at most one login account.
    await db.barber_accounts.create_index("barber_id", unique=True, name="uniq_account_barber")
    # Failed login attempts (see services/login_attempts.py); documents expire with the window.
    await db.login_failures.create_index(
        "at",
        expireAfterSeconds=int(login_attempts.FAILURE_WINDOW.total_seconds()),
        name="login_failures_ttl",
    )
    await db.login_failures.create_index(
        [("username", ASCENDING), ("ip", ASCENDING), ("at", ASCENDING)],
        name="login_failures_by_user_ip",
    )
    await db.barbers.create_index(
        [("active", ASCENDING), ("sort_order", ASCENDING), ("name", ASCENDING)],
        name="barbers_listing",
    )
    await db.services.create_index(
        [("active", ASCENDING), ("sort_order", ASCENDING)], name="services_listing"
    )
    # One offer per barber and service; also serves "services of this barber" lookups.
    await db.barber_services.create_index(
        [("barber_id", ASCENDING), ("service_id", ASCENDING)],
        unique=True,
        name="uniq_barber_service",
    )
    await db.barber_breaks.create_index(
        [("barber_id", ASCENDING), ("start", ASCENDING)], name="breaks_by_barber"
    )
    await db.service_blocks.create_index("end_date", name="blocks_by_end_date")


def get_db(request: Request) -> AsyncDatabase:
    """FastAPI dependency returning the app database (tests override it)."""
    return request.app.state.db
