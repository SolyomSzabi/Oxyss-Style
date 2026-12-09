"""Import from the old site's database. Fictional data in the old shape (uuid ids, float
prices, dates and times as strings)."""

from datetime import UTC, date, datetime, time

import pytest
from pymongo.asynchronous.database import AsyncDatabase

from app.cli import build_parser
from app.services import legacy_import as li
from app.services.schedule import local

NOW = datetime(2026, 12, 9, 10, 0, tzinfo=UTC)
TODAY = date(2026, 12, 9)


def source() -> dict[str, list[dict]]:
    return {
        "barbers": [
            {"id": "u-b1", "name": "Ádám Szabó", "is_available": True},
            {"id": "u-b2", "name": "Ana Pop", "is_available": False},
        ],
        "services": [
            {
                "id": "u-s1",
                "name": "Haircut",
                "name_hu": "Hajvágás",
                "name_ro": "Tuns",
                "description": "Wash and cut",
                "duration": 30,
                "base_price": 50.0,
                "category": "Men",
            },
            # old shape without translations; odd duration is rounded up to the grid
            {
                "id": "u-s2",
                "name": "Kids cut",
                "duration": 22,
                "base_price": 40,
                "category": "Kids",
            },
            {"id": "u-s3", "name": "Mystery", "duration": 30, "base_price": 10, "category": "Pets"},
        ],
        "barber_services": [
            {
                "id": "o1",
                "barber_id": "u-b1",
                "service_id": "u-s1",
                "price": 55.0,
                "is_available": True,
            },
            {
                "id": "o2",
                "barber_id": "u-b1",
                "service_id": "u-s2",
                "price": 40.0,
                "is_available": True,
            },
            {
                "id": "o3",
                "barber_id": "u-b2",
                "service_id": "u-s1",
                "price": 50.0,
                "is_available": False,
            },
            {"id": "o4", "barber_id": "gone", "service_id": "u-s1", "price": 50.0},
        ],
        "barber_breaks": [
            {
                "id": "k1",
                "barber_id": "u-b1",
                "break_date": "2026-12-10",
                "start_time": "12:00:00",
                "end_time": "13:00:00",
                "title": "Lunch",
            },
            {
                "id": "k2",
                "barber_id": "u-b1",
                "break_date": "2026-11-10",
                "start_time": "12:00:00",
                "end_time": "13:00:00",
                "title": "Old",
            },
        ],
        "appointments": [
            appt("a1", "2026-12-15", "10:00:00", status="confirmed"),
            appt("a2", "2025-06-01", "11:00:00", status="completed"),  # past retention
            appt("a3", "2026-12-15", "10:00:00", status="confirmed"),  # same slot as a1
            appt("a4", "2026-12-16", "09:00:00", service="u-s3"),  # skipped service
            appt("a5", "2026-12-16", "10:00:00", status="cancelled", price=None, duration=None),
        ],
    }


def appt(old_id, day, at, *, status="confirmed", service="u-s1", price=55.0, duration=30):
    return {
        "id": old_id,
        "customer_name": "Test Customer",
        "customer_email": "Test@Example.com",
        "customer_phone": "0700 000 111",
        "service_id": service,
        "service_name": "Haircut",
        "barber_id": "u-b1",
        "barber_name": "Ádám Szabó",
        "appointment_date": day,
        "appointment_time": at,
        "duration": duration,
        "price": price,
        "status": status,
        "created_at": "2025-05-20T08:00:00",
    }


def test_slugify_is_ascii_and_unique():
    taken: set[str] = set()
    assert li.slugify("Ádám Szabó", taken) == "adam-szabo"
    assert li.slugify("Ádám Szabó", taken) == "adam-szabo-2"
    assert li.slugify("Ș", taken) == "s-x"


def test_plan_maps_the_old_shape():
    plan = li.build_plan(source(), NOW, TODAY)

    assert [b.id for b in plan.barbers] == ["adam-szabo", "ana-pop"]
    assert plan.inactive_barbers == {"ana-pop"}
    cut, kids = plan.services
    assert (cut.id, cut.name.hu, cut.category, cut.base_price) == ("haircut", "Hajvágás", "men", 50)
    assert (kids.category, kids.duration_minutes, kids.name.ro) == ("children", 25, "Kids cut")
    # own price kept, equal price means the service default
    assert {(o.service_id, o.price) for o in plan.offers} == {("haircut", 55), ("kids-cut", None)}
    assert [b.title for b in plan.breaks] == ["Lunch"]  # past break left out
    assert [a["legacy_id"] for a in plan.appointments] == ["a1", "a2", "a3", "a5"]
    a1 = plan.appointments[0]
    assert a1["start"] == local(date(2026, 12, 15), time(10)).astimezone(UTC)
    assert a1["customer_phone"] == "+40700000111" and a1["customer_email"] == "test@example.com"
    assert a1["price_minor"] == 5500 and a1["service_ids"] == ["haircut"]
    assert plan.appointments[-1]["price_minor"] == 5500  # no price: the stylist's offer
    reasons = {(c, i) for c, i, _ in plan.skipped}
    assert {("services", "u-s3"), ("barber_services", "o3"), ("barber_services", "o4")} <= reasons
    assert ("appointments", "a4") in reasons
    assert "Test Customer" not in plan.summary() and "example.com" not in plan.summary()


async def test_apply_is_repeatable_and_anonymises_old_bookings(mongo_db: AsyncDatabase):
    plan = li.build_plan(source(), NOW, TODAY)

    first = await li.apply_plan(mongo_db, plan, NOW, retention_days=365)
    second = await li.apply_plan(mongo_db, li.build_plan(source(), NOW, TODAY), NOW, 365)

    assert first.created == {
        "barbers": 2,
        "services": 2,
        "offers": 2,
        "breaks": 1,
        "appointments": 3,
    }
    assert first.conflicts == ["a3"]  # a1 holds that slot
    assert first.anonymized == 1
    assert not any(second.created.values())
    assert second.existing["appointments"] == 3 and second.conflicts == ["a3"]
    assert await mongo_db.appointments.count_documents({}) == 3

    old = await mongo_db.appointments.find_one({"legacy_id": "a2"})
    assert (
        old["customer_name"] == "" and old["customer_phone"] is None and old["price_minor"] == 5500
    )
    assert (await mongo_db.barbers.find_one({"_id": "ana-pop"}))["active"] is False
    assert await mongo_db.barber_breaks.count_documents({}) == 1


def test_cli_dry_run_is_the_default():
    args = build_parser().parse_args(["legacy", "import"])
    assert (args.group, args.command, args.apply) == ("legacy", "import", False)
    assert build_parser().parse_args(["legacy", "import", "--apply"]).apply is True


@pytest.mark.parametrize("value", ["2026-12-15", datetime(2026, 12, 15, 9, tzinfo=UTC)])
def test_dates_as_strings_or_datetimes(value):
    assert li._date(value) == date(2026, 12, 15)
    assert li._minutes(None) == 30 and li._minutes(500) == 480
    assert li._datetime("nonsense", NOW) == NOW
    assert li._datetime("2026-01-01T00:00:00Z", NOW) == datetime(2026, 1, 1, tzinfo=UTC)
