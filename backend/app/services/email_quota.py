"""Daily caps on customer emails, so the shop's Gmail cannot be used to spam strangers.

One counter for all emails of a shop-local day and one per recipient and day, kept in
MongoDB (not in memory): Fly machines stop and start, and several may run at once.

A slot is reserved BEFORE sending with one atomic conditional upsert per counter:

    update_one({_id, count: {$lt: limit}}, {$inc: {count: 1}, $setOnInsert: {...}}, upsert=True)

If the counter is full the filter does not match, the upsert tries to insert the same
_id and fails with DuplicateKeyError. Two first-ever reservations racing for a missing
document can also collide, so one retry follows: by then the document exists, so a second
DuplicateKeyError really means "full".

The recipient is stored only as an HMAC-SHA256 of the lowercased address. The key is
derived from JWT_SECRET with a fixed label (domain separation, so the JWT key itself is
never used for this). No extra secret to configure; rotating JWT_SECRET only resets the
per-address counters of the current day. A keyed hash (not a plain SHA-256) keeps the
stored values from being reversed by trying known addresses. Counters expire by TTL.

Reservations count attempts: an email that later fails to send still used its slot. If
the per-address counter was taken but the total is full, the address slot is given back.
"""

import hashlib
import hmac
from datetime import datetime, timedelta
from enum import StrEnum

from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.config import Settings
from app.services.schedule import shop_today

COUNTER_TTL = timedelta(days=2)
_KEY_LABEL = b"oxyss-email-quota-v1"


class QuotaLimit(StrEnum):
    ADDRESS = "per-address"
    TOTAL = "total"


def address_key(settings: Settings, address: str) -> str:
    key = hmac.new(
        settings.jwt_secret.get_secret_value().encode(), _KEY_LABEL, hashlib.sha256
    ).digest()
    return hmac.new(key, address.strip().lower().encode(), hashlib.sha256).hexdigest()


async def _take(db: AsyncDatabase, counter_id: str, day: str, limit: int, now: datetime) -> bool:
    for _ in range(2):
        try:
            await db.email_quota.update_one(
                {"_id": counter_id, "count": {"$lt": limit}},
                {
                    "$inc": {"count": 1},
                    "$setOnInsert": {"day": day, "expires_at": now + COUNTER_TTL},
                },
                upsert=True,
            )
            return True
        except DuplicateKeyError:
            continue
    return False


async def reserve(
    db: AsyncDatabase, settings: Settings, address: str, now: datetime
) -> QuotaLimit | None:
    """Reserve one email to `address`. Returns None when allowed, else the limit that blocks."""
    day = shop_today(now).isoformat()
    address_id = f"addr:{day}:{address_key(settings, address)}"
    total_id = f"total:{day}"
    if not await _take(db, address_id, day, settings.email_per_address_daily_limit, now):
        return QuotaLimit.ADDRESS
    if not await _take(db, total_id, day, settings.email_daily_limit, now):
        await db.email_quota.update_one({"_id": address_id}, {"$inc": {"count": -1}})
        return QuotaLimit.TOTAL
    return None
