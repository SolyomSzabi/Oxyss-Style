"""One-off import from the old site's database (read only) into this one.

Owner decisions (2026-12-09): stylists, services and their prices come across; every
booking comes across, and those older than the retention period are anonymised right
after (like the daily purge); only today's and later breaks. Login accounts and contact
messages are not imported: accounts are created anew with the CLI, and the new site has
no contact form.

The old documents use uuid ids, float prices and dates/times as strings. Everything is
first turned into a Plan (validated with this app's own models, nothing written), so a
dry run shows exactly what would happen. Applying is safe to repeat: rows that already
exist are skipped.
"""

import re
import unicodedata
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, time, timedelta
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from pydantic import ValidationError
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.models.appointments import Status, normalize_phone
from app.models.availability import BreakCreate
from app.models.barbers import BarberCreate
from app.models.services import OfferSet, ServiceCreate
from app.services import availability, catalog, customer_data
from app.services import barbers as barber_service
from app.services.schedule import local

COLLECTIONS = ("barbers", "services", "barber_services", "barber_breaks", "appointments")
_CATEGORIES = {"men": "men", "women": "women", "kids": "children", "children": "children"}
_STATUSES = {s.value for s in Status}
DEFAULT_MINUTES = 30


@dataclass
class Plan:
    barbers: list[BarberCreate] = field(default_factory=list)
    inactive_barbers: set[str] = field(default_factory=set)
    services: list[ServiceCreate] = field(default_factory=list)
    offers: list[OfferSet] = field(default_factory=list)
    breaks: list[BreakCreate] = field(default_factory=list)
    appointments: list[dict[str, Any]] = field(default_factory=list)
    # (collection, old id, reason). Never holds customer data.
    skipped: list[tuple[str, str, str]] = field(default_factory=list)

    def summary(self) -> str:
        lines = [
            f"barbers: {len(self.barbers)} ({len(self.inactive_barbers)} inactive)",
            f"services: {len(self.services)}",
            f"offers: {len(self.offers)}",
            f"breaks (today and later): {len(self.breaks)}",
            f"appointments: {len(self.appointments)}",
            f"skipped: {len(self.skipped)}",
        ]
        lines += [f"  skip {coll} {old_id}: {reason}" for coll, old_id, reason in self.skipped]
        return "\n".join(lines)


def slugify(text: str, taken: set[str]) -> str:
    """'Szabó Ádám' -> 'szabo-adam'; unique within `taken` (which it extends)."""
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    base = re.sub(r"[^a-z0-9]+", "-", ascii_text.lower()).strip("-")[:28] or "item"
    if len(base) < 2:
        base = f"{base}-x"
    slug, n = base, 2
    while slug in taken:
        slug, n = f"{base}-{n}", n + 1
    taken.add(slug)
    return slug


def _money(value: Any) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _minutes(value: Any) -> int:
    """Round up to the 5-minute grid, within 5..480."""
    minutes = int(value or DEFAULT_MINUTES)
    return min(480, max(5, -(-minutes // 5) * 5))


def _text(doc: dict[str, Any], key: str) -> dict[str, str] | None:
    """{ro, hu, en} from name / name_hu / name_ro; the English one fills the gaps."""
    en = (doc.get(key) or "").strip()
    texts = {
        "en": en,
        "hu": (doc.get(f"{key}_hu") or "").strip() or en,
        "ro": (doc.get(f"{key}_ro") or "").strip() or en,
    }
    return texts if all(texts.values()) else None


def _date(value: Any) -> date:
    if isinstance(value, datetime):  # a datetime is also a date: keep only the day
        return value.date()
    return value if isinstance(value, date) else date.fromisoformat(str(value)[:10])


def _time(value: Any) -> time:
    return value if isinstance(value, time) else time.fromisoformat(str(value)[:8])


def _datetime(value: Any, default: datetime) -> datetime:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=UTC)
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return default
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)


def build_plan(source: dict[str, list[dict[str, Any]]], now: datetime, today: date) -> Plan:
    plan = Plan()
    barber_ids: dict[str, str] = {}
    barber_names: dict[str, str] = {}
    taken: set[str] = set()
    for order, doc in enumerate(source.get("barbers", [])):
        old = str(doc.get("id") or doc.get("_id"))
        try:
            barber = BarberCreate(
                id=slugify(doc.get("name") or "", taken),
                name=(doc.get("name") or "").strip(),
                sort_order=min(order * 10, 1000),
            )
        except ValidationError:
            plan.skipped.append(("barbers", old, "invalid name"))
            continue
        plan.barbers.append(barber)
        barber_ids[old], barber_names[barber.id] = barber.id, barber.name
        if doc.get("is_available") is False:
            plan.inactive_barbers.add(barber.id)

    services: dict[str, ServiceCreate] = {}
    taken = set()
    for order, doc in enumerate(source.get("services", [])):
        old = str(doc.get("id") or doc.get("_id"))
        category = _CATEGORIES.get(str(doc.get("category") or "men").strip().lower())
        name = _text(doc, "name")
        if category is None or name is None:
            plan.skipped.append(("services", old, "unknown category or missing name"))
            continue
        try:
            service = ServiceCreate(
                id=slugify(name["en"], taken),
                name=name,
                description=_text(doc, "description"),
                category=category,
                duration_minutes=_minutes(doc.get("duration")),
                base_price=_money(doc.get("base_price") or 0),
                sort_order=min(order * 10, 1000),
            )
        except (ValidationError, ArithmeticError, ValueError):
            plan.skipped.append(("services", old, "invalid price, duration or text"))
            continue
        plan.services.append(service)
        services[old] = service

    prices: dict[tuple[str, str], Decimal] = {}
    for doc in source.get("barber_services", []):
        old = str(doc.get("id") or doc.get("_id"))
        barber_id = barber_ids.get(str(doc.get("barber_id")))
        service = services.get(str(doc.get("service_id")))
        if barber_id is None or service is None:
            plan.skipped.append(("barber_services", old, "unknown barber or service"))
            continue
        if doc.get("is_available") is False:
            plan.skipped.append(("barber_services", old, "not offered"))
            continue
        price = _money(doc.get("price")) if doc.get("price") is not None else None
        plan.offers.append(
            OfferSet(
                barber_id=barber_id,
                service_id=service.id,
                price=None if price == service.base_price else price,
            )
        )
        prices[(barber_id, service.id)] = service.base_price if price is None else price

    for doc in source.get("barber_breaks", []):
        old = str(doc.get("id") or doc.get("_id"))
        barber_id = barber_ids.get(str(doc.get("barber_id")))
        try:
            day = _date(doc.get("break_date"))
            if day < today:
                continue  # owner decision: only today's and later breaks
            if barber_id is None:
                raise ValueError("unknown barber")
            plan.breaks.append(
                BreakCreate(
                    barber_id=barber_id,
                    date=day,
                    start_time=_time(doc.get("start_time")),
                    end_time=_time(doc.get("end_time")),
                    title=(doc.get("title") or "Break").strip()[:80] or "Break",
                )
            )
        except (ValidationError, ValueError):
            plan.skipped.append(("barber_breaks", old, "invalid date, time or barber"))

    for doc in source.get("appointments", []):
        old = str(doc.get("id") or doc.get("_id"))
        barber_id = barber_ids.get(str(doc.get("barber_id")))
        service = services.get(str(doc.get("service_id")))
        status = str(doc.get("status") or "").lower()
        if barber_id is None or service is None:
            plan.skipped.append(("appointments", old, "unknown barber or service"))
            continue
        if status not in _STATUSES:
            plan.skipped.append(("appointments", old, "unknown status"))
            continue
        try:
            start = local(_date(doc.get("appointment_date")), _time(doc.get("appointment_time")))
        except (ValueError, TypeError):
            plan.skipped.append(("appointments", old, "invalid date or time"))
            continue
        minutes = _minutes(doc.get("duration") or service.duration_minutes)
        price = doc.get("price")
        price_minor = int(
            (
                _money(price)
                if price is not None
                else prices.get((barber_id, service.id), service.base_price)
            )
            * 100
        )
        start_utc = start.astimezone(UTC)
        plan.appointments.append(
            {
                "barber_id": barber_id,
                "service_id": service.id,
                "service_ids": [service.id],
                "start": start_utc,
                "end": start_utc + timedelta(minutes=minutes),
                "status": status,
                "after_hours": False,
                "price_minor": price_minor,
                "duration_minutes": minutes,
                "service_name": service.name.model_dump(),
                "barber_name": barber_names[barber_id],
                "customer_name": (doc.get("customer_name") or "").strip()[:80],
                "customer_phone": _phone(doc.get("customer_phone")),
                "customer_email": (doc.get("customer_email") or "").strip().lower() or None,
                "note": None,
                "lang": "ro",
                "source": "online",
                "created_by": None,
                "created_at": _datetime(doc.get("created_at"), now),
                "updated_at": now,
                "legacy_id": old,
            }
        )
    return plan


def _phone(value: Any) -> str | None:
    raw = (value or "").strip()
    if not raw:
        return None
    try:
        return normalize_phone(raw)
    except ValueError:
        return raw[:40]  # kept as typed; staff can still read it


async def read_source(db: AsyncDatabase) -> dict[str, list[dict[str, Any]]]:
    return {name: await db[name].find({}).to_list(length=None) for name in COLLECTIONS}


@dataclass
class ApplyResult:
    created: dict[str, int] = field(default_factory=dict)
    existing: dict[str, int] = field(default_factory=dict)
    conflicts: list[str] = field(default_factory=list)  # legacy appointment ids
    anonymized: int = 0

    def summary(self) -> str:
        lines = [
            f"{name}: {self.created.get(name, 0)} created, "
            f"{self.existing.get(name, 0)} already there"
            for name in ("barbers", "services", "offers", "breaks", "appointments")
        ]
        lines.append(f"appointments clashing with another booking (skipped): {len(self.conflicts)}")
        lines += [f"  conflict {old_id}" for old_id in self.conflicts]
        lines.append(f"anonymized (older than the retention period): {self.anonymized}")
        return "\n".join(lines)


async def apply_plan(
    db: AsyncDatabase, plan: Plan, now: datetime, retention_days: int
) -> ApplyResult:
    result = ApplyResult()

    def count(kind: str, created: bool) -> None:
        bucket = result.created if created else result.existing
        bucket[kind] = bucket.get(kind, 0) + 1

    for barber in plan.barbers:
        try:
            await barber_service.create_barber(db, barber)
            count("barbers", True)
        except barber_service.BarberAlreadyExistsError:
            count("barbers", False)
    for service in plan.services:
        try:
            await catalog.create_service(db, service)
            count("services", True)
        except catalog.ServiceAlreadyExistsError:
            count("services", False)
    for offer in plan.offers:
        exists = await db.barber_services.count_documents(
            {"barber_id": offer.barber_id, "service_id": offer.service_id}, limit=1
        )
        if not exists:
            await catalog.set_offer(db, offer)
        count("offers", not exists)
    for item in plan.breaks:
        start = local(item.date, item.start_time)
        exists = await db.barber_breaks.count_documents(
            {"barber_id": item.barber_id, "start": start}, limit=1
        )
        if not exists:
            await availability.create_break(db, item)
        count("breaks", not exists)
    for doc in plan.appointments:
        if await db.appointments.count_documents({"legacy_id": doc["legacy_id"]}, limit=1):
            count("appointments", False)
            continue
        try:
            await db.appointments.insert_one(dict(doc))
            count("appointments", True)
        except DuplicateKeyError:
            result.conflicts.append(doc["legacy_id"])
    # Deactivate last: offers and bookings of an inactive stylist still come across.
    for barber_id in plan.inactive_barbers:
        await barber_service.deactivate_barber(db, barber_id)
    result.anonymized = await customer_data.purge_customer_data(db, now, retention_days)
    return result
