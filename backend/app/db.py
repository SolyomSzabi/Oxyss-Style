from fastapi import Request
from pymongo import ASCENDING, AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import OperationFailure

from app.config import Settings
from app.services import blocklist, login_attempts
from app.services.availability import BUSY_STATUSES


def create_client(settings: Settings) -> AsyncMongoClient:
    # timeoutMS must stay well below the booking lock lease (locks.LOCK_LEASE, 15 s): a
    # stalled operation has to fail before the lock can expire and be taken by another
    # request, or two overlapping bookings could both be inserted.
    return AsyncMongoClient(settings.mongo_url.get_secret_value(), tz_aware=True, timeoutMS=5000)


_SLOT_INDEX_PREFIX = "uniq_barber_slot"
_INDEX_NOT_FOUND = 27


def slot_index_name(statuses: list[str]) -> str:
    """The double-booking index is named after the statuses it covers, so a change of
    BUSY_STATUSES creates a new index instead of clashing with the old one's options."""
    return f"{_SLOT_INDEX_PREFIX}_{'_'.join(sorted(statuses))}"


async def _ensure_slot_index(db: AsyncDatabase) -> None:
    """Create the double-booking index for the current busy statuses, then drop outdated ones.

    Create first, drop second: there is never a moment without a unique index. Several
    machines may run this at once; creating an identical index is a no-op and an index
    another machine already dropped is not an error. An older release rolled back to
    creates its own (differently named) index next to this one instead of failing.
    """
    name = slot_index_name(BUSY_STATUSES)
    await db.appointments.create_index(
        [("barber_id", ASCENDING), ("start", ASCENDING)],
        unique=True,
        partialFilterExpression={"status": {"$in": BUSY_STATUSES}},
        name=name,
    )
    existing = await db.appointments.index_information()
    for outdated in (n for n in existing if n.startswith(_SLOT_INDEX_PREFIX) and n != name):
        try:
            await db.appointments.drop_index(outdated)
        except OperationFailure as exc:
            if exc.code != _INDEX_NOT_FOUND:
                raise


async def ensure_indexes(db: AsyncDatabase) -> None:
    """Create the indexes the app relies on. Safe to run on every startup."""
    # Blocks double booking at the database level. Cancelled appointments are
    # excluded so their slot can be booked again.
    await _ensure_slot_index(db)
    await db.appointments.create_index(
        [("barber_id", ASCENDING), ("start", ASCENDING)], name="appointments_by_barber"
    )
    # Counting a customer's no-shows for every booking staff look at (services/standing.py).
    await db.appointments.create_index(
        "status", partialFilterExpression={"status": "no_show"}, name="no_shows"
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
    # Daily email counters (see services/email_quota.py); expired by their own timestamp.
    await db.email_quota.create_index("expires_at", expireAfterSeconds=0, name="email_quota_ttl")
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
    # One entry per phone number or email address; also serves the booking check.
    await db.blocked_contacts.create_index(
        [("kind", ASCENDING), ("value", ASCENDING)], unique=True, name="uniq_blocked_contact"
    )
    # The privacy policy promises that a block ends by itself.
    await db.blocked_contacts.create_index(
        "created_at",
        expireAfterSeconds=int(blocklist.BLOCK_LIFETIME.total_seconds()),
        name="blocked_contacts_ttl",
    )


def get_db(request: Request) -> AsyncDatabase:
    """FastAPI dependency returning the app database (tests override it)."""
    return request.app.state.db
