"""Limits on failed logins, stored in MongoDB (production runs several machines).

Two limits, both over a sliding FAILURE_WINDOW:
- a hard lock per (username, client network; IPv4 address or IPv6 /48, see
  ratelimit.login_network): MAX_FAILURES_PER_IP failures from one address lock
  that username for that address only, so an attacker cannot lock a barber out of their
  own account from elsewhere;
- a backstop per username across all addresses: MAX_FAILURES_PER_USER, against guessing
  spread over many IPs.

The attempt is reserved atomically BEFORE the password is checked: insert a document
{username, ip, at}, then count the documents inside the window. If a count is over its
limit the reservation is deleted and the login is refused (429) without any bcrypt work.
After the check a successful login deletes its reservation, a failed one keeps it (so
only failures count). Because every request inserts before it counts, N parallel requests
can never get more than the limit through to bcrypt (they may over-refuse when they all
arrive at once, which is the safe direction). A TTL index removes old documents.

Trade-off: an attacker with many IPs can still reach the username backstop and block that
username everywhere for up to the window; 100 failures is far above what a barber causes.
"""

from datetime import datetime, timedelta

from bson import ObjectId
from pymongo.asynchronous.database import AsyncDatabase

FAILURE_WINDOW = timedelta(minutes=15)
MAX_FAILURES_PER_IP = 10
MAX_FAILURES_PER_USER = 100


async def reserve_attempt(
    db: AsyncDatabase, username: str, ip: str, now: datetime
) -> ObjectId | None:
    """A reservation id if this attempt may proceed, or None if it is over a limit."""
    result = await db.login_failures.insert_one({"username": username, "ip": ip, "at": now})
    since = {"$gt": now - FAILURE_WINDOW}
    # limit= stops counting early; one more than the maximum is enough to know.
    by_ip = await db.login_failures.count_documents(
        {"username": username, "ip": ip, "at": since}, limit=MAX_FAILURES_PER_IP + 1
    )
    by_user = await db.login_failures.count_documents(
        {"username": username, "at": since}, limit=MAX_FAILURES_PER_USER + 1
    )
    if by_ip > MAX_FAILURES_PER_IP or by_user > MAX_FAILURES_PER_USER:
        await db.login_failures.delete_one({"_id": result.inserted_id})
        return None
    return result.inserted_id


async def release_attempt(db: AsyncDatabase, reservation: ObjectId) -> None:
    """The login succeeded: it does not count as a failure."""
    await db.login_failures.delete_one({"_id": reservation})
