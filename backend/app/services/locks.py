"""Short-lived per-barber, per-day lock so booking checks and inserts don't interleave.

The unique index on (barber, start) only stops identical start times; two overlapping
bookings with different starts need the check-then-insert to be serialized. The lock is a
document in `booking_locks`; the TTL index there only cleans up after a crashed holder.
"""

import asyncio
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import date, timedelta

from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.services.clock import utcnow

LOCK_LEASE = timedelta(seconds=15)
LOCK_WAIT = timedelta(seconds=1.5)
LOCK_RETRY = timedelta(milliseconds=50)


class BookingBusyError(Exception):
    """Someone else is booking this barber and day right now."""


@asynccontextmanager
async def barber_day_lock(
    db: AsyncDatabase,
    barber_id: str,
    day: date,
    *,
    lease: timedelta = LOCK_LEASE,
    wait: timedelta = LOCK_WAIT,
    retry: timedelta = LOCK_RETRY,
) -> AsyncIterator[None]:
    key = f"{barber_id}:{day.isoformat()}"
    token = uuid.uuid4().hex
    loop = asyncio.get_running_loop()
    give_up = loop.time() + wait.total_seconds()
    while True:
        now = utcnow()
        try:
            # Matches only a missing or expired lock; for a live one the upsert tries to
            # insert the same _id and fails, which means "held".
            await db.booking_locks.update_one(
                {"_id": key, "expires_at": {"$lte": now}},
                {"$set": {"token": token, "expires_at": now + lease}},
                upsert=True,
            )
            break
        except DuplicateKeyError:
            if loop.time() >= give_up:
                raise BookingBusyError(key) from None
            await asyncio.sleep(retry.total_seconds())
    try:
        yield
    finally:
        await db.booking_locks.delete_one({"_id": key, "token": token})
