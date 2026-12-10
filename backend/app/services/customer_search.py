"""Suggesting earlier customers while staff type a name or phone number."""

import re
from typing import Any

from pymongo.asynchronous.database import AsyncDatabase

MAX_CUSTOMER_SUGGESTIONS = 8
# Typed without accents, "peter" still finds "Péter" and "stefan" finds "Ștefan".
_LOOSE_LETTERS = {
    "a": "aáâăä",
    "e": "eé",
    "i": "iíî",
    "o": "oóöő",
    "u": "uúüű",
    "s": "sșş",
    "t": "tțţ",
}


def _loose_pattern(text: str) -> str:
    parts = []
    for char in text.lower():
        letters = _LOOSE_LETTERS.get(char)
        parts.append(f"[{letters}]" if letters else re.escape(char))
    return "".join(parts)


async def find_customers(
    db: AsyncDatabase, text: str, limit: int = MAX_CUSTOMER_SUGGESTIONS
) -> list[dict[str, Any]]:
    """Earlier customers whose name (or phone, when digits are typed) contains `text`.

    One row per name and phone, the most recent visit first. The email (and the language
    its emails go out in) come from the newest booking that has one. Anonymized
    appointments are never matched. A full scan of the appointments is fine at this shop's
    size (a few thousand).
    """
    conditions: list[dict[str, Any]] = [
        {"customer_name": {"$regex": _loose_pattern(text.strip()), "$options": "i"}}
    ]
    digits = re.sub(r"\D", "", text)
    if len(digits) >= 3:
        conditions.append({"customer_phone": {"$regex": re.escape(digits)}})
    pipeline: list[dict[str, Any]] = [
        {
            "$match": {
                "anonymized_at": {"$exists": False},
                "customer_phone": {"$type": "string", "$ne": ""},
                "$or": conditions,
            }
        },
        {"$sort": {"start": -1}},
        {
            "$group": {
                "_id": {"name": {"$toLower": "$customer_name"}, "phone": "$customer_phone"},
                "name": {"$first": "$customer_name"},
                "phone": {"$first": "$customer_phone"},
                "contacts": {"$push": {"email": "$customer_email", "lang": "$lang"}},
                "last": {"$first": "$start"},
            }
        },
        {"$sort": {"last": -1}},
        {"$limit": limit},
    ]
    rows = await (await db.appointments.aggregate(pipeline)).to_list()
    suggestions = []
    for row in rows:
        contact = next((c for c in row["contacts"] if c.get("email")), row["contacts"][0])
        suggestions.append(
            {
                "name": row["name"],
                "phone": row["phone"],
                "email": contact.get("email"),
                "lang": contact.get("lang") or "ro",
            }
        )
    return suggestions
