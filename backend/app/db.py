from pymongo import ASCENDING, AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase

from app.config import Settings


def create_client(settings: Settings) -> AsyncMongoClient:
    return AsyncMongoClient(settings.mongo_url.get_secret_value(), tz_aware=True)


async def ensure_indexes(db: AsyncDatabase) -> None:
    """Create the indexes the app relies on. Safe to run on every startup."""
    # Blocks double booking at the database level. Cancelled appointments are
    # excluded so their slot can be booked again.
    await db.appointments.create_index(
        [("barber_id", ASCENDING), ("start", ASCENDING)],
        unique=True,
        partialFilterExpression={"status": {"$in": ["pending", "confirmed", "completed"]}},
        name="uniq_barber_slot",
    )
    await db.barber_accounts.create_index("username", unique=True, name="uniq_username")
