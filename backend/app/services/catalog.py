"""Services offered by the shop and which barber offers them at what price."""

from dataclasses import dataclass
from typing import Any

from pymongo import ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.models.appointments import MAX_SERVICES_PER_BOOKING
from app.models.common import to_minor
from app.models.services import OfferSet, ServiceCreate, ServiceUpdate
from app.services.clock import utcnow

SERVICE_ORDER = [("sort_order", 1), ("_id", 1)]
_MONEY_FIELDS = {"base_price": "base_price_minor", "after_hours_price": "after_hours_price_minor"}


class ServiceAlreadyExistsError(Exception):
    """Raised when creating a service whose id is already taken."""


class UnknownBarberOrServiceError(Exception):
    """Raised when an offer refers to a barber or service that does not exist."""


@dataclass(frozen=True)
class Offer:
    """A service as a given barber offers it: the price paid and the time it takes."""

    service: dict[str, Any]
    price_minor: int
    duration_minutes: int


MAX_BUNDLE_SERVICES = MAX_SERVICES_PER_BOOKING


@dataclass(frozen=True)
class Bundle:
    """Services booked together: one barber does them one after the other, in one slot.

    Duration and price are the sums of the barber's offers. `duration_minutes` may be
    shortened by staff (dataclasses.replace); the price stays the sum.
    """

    offers: tuple[Offer, ...]
    duration_minutes: int

    @classmethod
    def of(cls, offers: list[Offer]) -> "Bundle":
        if not offers:
            raise ValueError("a bundle needs at least one service")
        return cls(tuple(offers), sum(o.duration_minutes for o in offers))

    @property
    def services(self) -> list[dict[str, Any]]:
        return [o.service for o in self.offers]

    @property
    def service_ids(self) -> list[str]:
        return [o.service["_id"] for o in self.offers]

    @property
    def price_minor(self) -> int:
        return sum(o.price_minor for o in self.offers)

    @property
    def after_hours_price_minor(self) -> int | None:
        """Sum of the after-hours prices; None if any service can't be booked after hours."""
        return after_hours_price_minor(self.services)

    @property
    def name(self) -> dict[str, str]:
        """Names joined per language, e.g. {"hu": "Női hajvágás + Festés", ...}."""
        return bundle_name(self.services)


def after_hours_price_minor(services: list[dict[str, Any]]) -> int | None:
    prices = [s.get("after_hours_price_minor") for s in services]
    if any(p is None for p in prices):
        return None
    return sum(prices)


def bundle_name(services: list[dict[str, Any]]) -> dict[str, str]:
    langs = services[0]["name"].keys()
    return {
        lang: " + ".join(s["name"].get(lang) or next(iter(s["name"].values())) for s in services)
        for lang in langs
    }


def _money_to_minor(fields: dict[str, Any]) -> dict[str, Any]:
    """Rename money fields to their stored *_minor names, converting RON to bani."""
    out = {}
    for key, value in fields.items():
        if key in _MONEY_FIELDS:
            out[_MONEY_FIELDS[key]] = None if value is None else to_minor(value)
        else:
            out[key] = value
    return out


async def list_active_services(db: AsyncDatabase) -> list[dict[str, Any]]:
    return await db.services.find({"active": True}).sort(SERVICE_ORDER).to_list(length=None)


async def list_all_services(db: AsyncDatabase) -> list[dict[str, Any]]:
    """Active and inactive services (admin view)."""
    return await db.services.find().sort(SERVICE_ORDER).to_list(length=None)


async def get_service(
    db: AsyncDatabase, service_id: str, *, active_only: bool = True
) -> dict[str, Any] | None:
    query: dict[str, Any] = {"_id": service_id}
    if active_only:
        query["active"] = True
    return await db.services.find_one(query)


async def create_service(db: AsyncDatabase, data: ServiceCreate) -> dict[str, Any]:
    now = utcnow()
    fields = _money_to_minor(data.model_dump(mode="python", exclude={"id"}))
    fields["category"] = data.category.value
    doc = {"_id": data.id, **fields, "active": True, "created_at": now, "updated_at": now}
    try:
        await db.services.insert_one(doc)
    except DuplicateKeyError as exc:
        raise ServiceAlreadyExistsError(data.id) from exc
    return doc


async def update_service(
    db: AsyncDatabase, service_id: str, data: ServiceUpdate
) -> dict[str, Any] | None:
    changes = _money_to_minor(data.model_dump(exclude_unset=True, mode="python"))
    if "category" in changes:
        changes["category"] = changes["category"].value
    changes["updated_at"] = utcnow()
    return await db.services.find_one_and_update(
        {"_id": service_id}, {"$set": changes}, return_document=ReturnDocument.AFTER
    )


async def deactivate_service(db: AsyncDatabase, service_id: str) -> bool:
    result = await db.services.update_one(
        {"_id": service_id}, {"$set": {"active": False, "updated_at": utcnow()}}
    )
    return result.matched_count == 1


async def set_offer(db: AsyncDatabase, data: OfferSet) -> None:
    """Create or replace the offer of a service by a barber."""
    if await db.barbers.count_documents({"_id": data.barber_id}, limit=1) == 0:
        raise UnknownBarberOrServiceError(f"barber not found: {data.barber_id}")
    if await db.services.count_documents({"_id": data.service_id}, limit=1) == 0:
        raise UnknownBarberOrServiceError(f"service not found: {data.service_id}")
    now = utcnow()
    fields = {
        "price_minor": None if data.price is None else to_minor(data.price),
        "duration_minutes": data.duration_minutes,
    }
    await db.barber_services.update_one(
        {"barber_id": data.barber_id, "service_id": data.service_id},
        {
            "$set": {**fields, "updated_at": now},
            "$setOnInsert": {"created_at": now},
        },
        upsert=True,
    )


async def remove_offer(db: AsyncDatabase, barber_id: str, service_id: str) -> bool:
    # Offers carry no history: appointments will store their own price and duration.
    result = await db.barber_services.delete_one({"barber_id": barber_id, "service_id": service_id})
    return result.deleted_count == 1


async def list_barber_offers(db: AsyncDatabase, barber_id: str) -> list[Offer]:
    """Active services offered by a barber, in display order, with the barber's price."""
    offers = await db.barber_services.find({"barber_id": barber_id}).to_list(length=None)
    if not offers:
        return []
    offer_by_service = {o["service_id"]: o for o in offers}
    services = await (
        db.services.find({"_id": {"$in": list(offer_by_service)}, "active": True})
        .sort(SERVICE_ORDER)
        .to_list(length=None)
    )
    return [_offer(s, offer_by_service[s["_id"]]) for s in services]


async def get_offers(
    db: AsyncDatabase, barber_id: str, service_ids: list[str]
) -> list[Offer] | None:
    """The barber's offers for these active services, in the order given; None if any is
    missing. Two queries whatever the number of services."""
    offers = await db.barber_services.find(
        {"barber_id": barber_id, "service_id": {"$in": service_ids}}
    ).to_list(length=None)
    services = await db.services.find({"_id": {"$in": service_ids}, "active": True}).to_list(
        length=None
    )
    offer_by_id = {o["service_id"]: o for o in offers}
    service_by_id = {s["_id"]: s for s in services}
    if any(i not in offer_by_id or i not in service_by_id for i in service_ids):
        return None
    return [_offer(service_by_id[i], offer_by_id[i]) for i in service_ids]


async def get_offer(db: AsyncDatabase, barber_id: str, service_id: str) -> Offer | None:
    """The bookable offer for one barber and service, or None if it isn't offered."""
    offer = await db.barber_services.find_one({"barber_id": barber_id, "service_id": service_id})
    if offer is None:
        return None
    service = await get_service(db, service_id)
    if service is None:
        return None
    return _offer(service, offer)


def _offer(service: dict[str, Any], offer: dict[str, Any]) -> Offer:
    """Apply the barber's overrides; a missing or null override means the service default."""
    price_minor = offer.get("price_minor")
    return Offer(
        service=service,
        price_minor=service["base_price_minor"] if price_minor is None else price_minor,
        duration_minutes=offer.get("duration_minutes") or service["duration_minutes"],
    )
