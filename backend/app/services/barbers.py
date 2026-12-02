from typing import Any

from pymongo import ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.models.barbers import BarberCreate, BarberUpdate
from app.services.clock import utcnow


class BarberAlreadyExistsError(Exception):
    """Raised when creating a barber whose id is already taken."""


async def list_active_barbers(db: AsyncDatabase) -> list[dict[str, Any]]:
    cursor = db.barbers.find({"active": True}).sort([("sort_order", 1), ("name", 1)])
    return await cursor.to_list(length=None)


async def list_all_barbers(db: AsyncDatabase) -> list[dict[str, Any]]:
    """Active and inactive barbers (admin view)."""
    return await db.barbers.find().sort([("sort_order", 1), ("name", 1)]).to_list(length=None)


async def get_barber(
    db: AsyncDatabase, barber_id: str, *, active_only: bool = True
) -> dict[str, Any] | None:
    query: dict[str, Any] = {"_id": barber_id}
    if active_only:
        query["active"] = True
    return await db.barbers.find_one(query)


async def create_barber(db: AsyncDatabase, data: BarberCreate) -> dict[str, Any]:
    now = utcnow()
    doc = {
        "_id": data.id,
        "name": data.name,
        "image_url": str(data.image_url) if data.image_url else None,
        "sort_order": data.sort_order,
        "active": True,
        "created_at": now,
        "updated_at": now,
    }
    try:
        await db.barbers.insert_one(doc)
    except DuplicateKeyError as exc:
        raise BarberAlreadyExistsError(data.id) from exc
    return doc


async def update_barber(
    db: AsyncDatabase, barber_id: str, data: BarberUpdate
) -> dict[str, Any] | None:
    changes = data.model_dump(exclude_unset=True, mode="json")
    changes["updated_at"] = utcnow()
    return await db.barbers.find_one_and_update(
        {"_id": barber_id}, {"$set": changes}, return_document=ReturnDocument.AFTER
    )


async def deactivate_barber(db: AsyncDatabase, barber_id: str) -> bool:
    result = await db.barbers.update_one(
        {"_id": barber_id}, {"$set": {"active": False, "updated_at": utcnow()}}
    )
    return result.matched_count == 1
