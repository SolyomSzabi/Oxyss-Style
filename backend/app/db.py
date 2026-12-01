from fastapi import Request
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
