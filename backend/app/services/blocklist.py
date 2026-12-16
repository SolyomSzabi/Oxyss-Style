"""Customers who may not book online, by phone number or email address.

Staff can still book them by hand; only the public booking form checks this list.
"""

from datetime import datetime
from typing import Any

from bson import ObjectId
from bson.errors import InvalidId
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.models.blocklist import BlockedContactCreate, ContactKind


class AlreadyBlockedError(Exception):
    """This phone number or email address is already on the list."""


async def list_blocked(db: AsyncDatabase) -> list[dict[str, Any]]:
    return await db.blocked_contacts.find().sort("created_at", -1).to_list(None)


async def block(
    db: AsyncDatabase, data: BlockedContactCreate, now: datetime, created_by: str
) -> dict[str, Any]:
    doc = {
        "kind": data.kind.value,
        "value": data.value,
        "note": data.note or None,
        "created_at": now,
        "created_by": created_by,
    }
    try:
        result = await db.blocked_contacts.insert_one(doc)
    except DuplicateKeyError as exc:
        raise AlreadyBlockedError(data.value) from exc
    return {**doc, "_id": result.inserted_id}


async def unblock(db: AsyncDatabase, blocked_id: str) -> bool:
    """False when there is no such entry."""
    try:
        oid = ObjectId(blocked_id)
    except InvalidId:
        return False
    result = await db.blocked_contacts.delete_one({"_id": oid})
    return result.deleted_count == 1


async def is_blocked(db: AsyncDatabase, phone: str, email: str | None) -> bool:
    """Both arrive normalized by the booking model, as they are stored here."""
    contacts = [{"kind": ContactKind.PHONE.value, "value": phone}]
    if email:
        contacts.append({"kind": ContactKind.EMAIL.value, "value": email})
    return await db.blocked_contacts.find_one({"$or": contacts}, {"_id": 1}) is not None
