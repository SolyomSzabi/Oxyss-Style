"""How reliable the customer of a booking is: missed appointments, and whether blocked.

Customers have no account, so the phone number or the email address tells them apart.
"""

from typing import Any, NamedTuple

from pymongo.asynchronous.database import AsyncDatabase

from app.models.appointments import Status
from app.models.blocklist import ContactKind


class Standing(NamedTuple):
    no_shows: int
    blocked: bool


async def standings(db: AsyncDatabase, docs: list[dict[str, Any]]) -> list[Standing]:
    """One per appointment, in the same order. A no-show counts when its phone number or its
    email address is the same; the appointment itself counts too when it was missed."""
    phones = {doc["customer_phone"] for doc in docs if doc.get("customer_phone")}
    emails = {doc["customer_email"] for doc in docs if doc.get("customer_email")}
    if not phones and not emails:
        return [Standing(0, False) for _ in docs]

    missed = await db.appointments.find(
        {
            "status": Status.NO_SHOW.value,
            "$or": [
                {"customer_phone": {"$in": list(phones)}},
                {"customer_email": {"$in": list(emails)}},
            ],
        },
        {"customer_phone": 1, "customer_email": 1},
    ).to_list(None)
    entries = await db.blocked_contacts.find(
        {
            "$or": [
                {"kind": ContactKind.PHONE.value, "value": {"$in": list(phones)}},
                {"kind": ContactKind.EMAIL.value, "value": {"$in": list(emails)}},
            ]
        },
        {"value": 1},
    ).to_list(None)
    blocked = {entry["value"] for entry in entries}

    def of(doc: dict[str, Any]) -> Standing:
        phone, email = doc.get("customer_phone"), doc.get("customer_email")
        return Standing(
            no_shows=sum(
                1
                for other in missed
                if (phone and other.get("customer_phone") == phone)
                or (email and other.get("customer_email") == email)
            ),
            blocked=phone in blocked or email in blocked,
        )

    return [of(doc) for doc in docs]
