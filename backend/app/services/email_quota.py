"""Daily caps on customer emails, so the shop's Gmail cannot be used to spam strangers.

One counter for all emails of a shop-local day and one per recipient and day, kept in
MongoDB (not in memory): Fly machines stop and start, and several may run at once.

A slot is reserved BEFORE sending with one atomic conditional upsert per counter:

    find_one_and_update({_id, count: {$lt: limit}}, {$inc: {count: 1}, $setOnInsert: {...}},
                        upsert=True)

If the counter is full the filter does not match, the upsert tries to insert the same
_id and fails with DuplicateKeyError. Two first-ever reservations racing for a missing
document can also collide, so one retry follows: by then the document exists, so a second
DuplicateKeyError really means "full".

Staff reserve: public (online) confirmations also take a slot in a third counter,
"public", limited to daily_limit - email_staff_reserve; staff-initiated emails (manual
bookings, move notices) skip it and may use the whole total. So a flood of throwaway
public bookings can never use more than daily_limit - reserve of the total, and staff mail
always has room. Every counter is its own conditional upsert, so each limit is race-safe.

Alerts without extra writes: the increment returns the new count, so exactly one
reservation sees the count reach 80% (WARNING) or the limit (ERROR) of the total or public
counter. Log-based alerts can match these lines; they never contain addresses.

The recipient is stored only as an HMAC-SHA256 of the canonical address (lowercase, no
+tag, no dots in Gmail local parts, so aliases share one counter). The key is derived from
JWT_SECRET with a fixed label (domain separation, so the JWT key itself is never used for
this). No extra secret to configure; rotating JWT_SECRET only resets the per-address
counters of the current day. A keyed hash (not a plain SHA-256) keeps the stored values
from being reversed by trying known addresses. Counters expire by TTL.

Reservations count attempts: an email that later fails to send still used its slot. When a
later counter is full, the counters already taken are given back.
"""

import hashlib
import hmac
import logging
import math
from datetime import datetime, timedelta
from enum import StrEnum

from pymongo import ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.config import Settings
from app.services.schedule import shop_today

logger = logging.getLogger(__name__)

COUNTER_TTL = timedelta(days=2)
_KEY_LABEL = b"oxyss-email-quota-v1"
_GMAIL_DOMAINS = {"gmail.com", "googlemail.com"}
WARN_FRACTION = 0.8


class QuotaLimit(StrEnum):
    ADDRESS = "per-address"
    PUBLIC = "public"
    TOTAL = "total"


def canonical_address(address: str) -> str:
    """The address as one mailbox, for the quota key only: lowercase, no +tag, and no dots in
    Gmail local parts (googlemail.com is gmail.com), so aliases share one counter."""
    local, _, domain = address.strip().lower().rpartition("@")
    local = local.split("+", 1)[0]
    if domain in _GMAIL_DOMAINS:
        local, domain = local.replace(".", ""), "gmail.com"
    return f"{local}@{domain}"


def address_key(settings: Settings, address: str) -> str:
    key = hmac.new(
        settings.jwt_secret.get_secret_value().encode(), _KEY_LABEL, hashlib.sha256
    ).digest()
    return hmac.new(key, canonical_address(address).encode(), hashlib.sha256).hexdigest()


async def _take(
    db: AsyncDatabase, counter_id: str, day: str, limit: int, now: datetime
) -> int | None:
    """Increment the counter unless it is at `limit`. Returns the new count, None when full."""
    if limit <= 0:  # an upsert would insert a first document even though nothing is allowed
        return None
    for _ in range(2):
        try:
            doc = await db.email_quota.find_one_and_update(
                {"_id": counter_id, "count": {"$lt": limit}},
                {
                    "$inc": {"count": 1},
                    "$setOnInsert": {"day": day, "expires_at": now + COUNTER_TTL},
                },
                upsert=True,
                return_document=ReturnDocument.AFTER,
            )
            return doc["count"]
        except DuplicateKeyError:
            continue
    return None


def _alert(name: str, count: int, limit: int) -> None:
    if count == limit:
        logger.error("email %s daily limit reached (%d)", name, limit)
    elif count == math.ceil(limit * WARN_FRACTION):
        logger.warning("email %s daily limit is 80%% used (%d of %d)", name, count, limit)


async def reserve(
    db: AsyncDatabase, settings: Settings, address: str, now: datetime, *, staff: bool
) -> QuotaLimit | None:
    """Reserve one email to `address`. Returns None when allowed, else the limit that blocks.
    `staff` is True for emails staff caused (manual booking, move notice)."""
    day = shop_today(now).isoformat()
    total_limit = settings.email_daily_limit
    public_limit = max(0, total_limit - settings.email_staff_reserve)
    steps: list[tuple[str, int, QuotaLimit, str | None]] = [
        (
            f"addr:{day}:{address_key(settings, address)}",
            settings.email_per_address_daily_limit,
            QuotaLimit.ADDRESS,
            None,
        )
    ]
    if not staff:
        steps.append((f"public:{day}", public_limit, QuotaLimit.PUBLIC, "public"))
    steps.append((f"total:{day}", total_limit, QuotaLimit.TOTAL, "total"))

    taken: list[str] = []
    for counter_id, limit, kind, name in steps:
        count = await _take(db, counter_id, day, limit, now)
        if count is None:
            for done in taken:
                await db.email_quota.update_one({"_id": done}, {"$inc": {"count": -1}})
            return kind
        taken.append(counter_id)
        if name:
            _alert(name, count, limit)
    return None
