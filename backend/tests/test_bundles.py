"""Several services in one booking: one barber, one slot, summed duration and price."""

from datetime import time

import pytest
from httpx import AsyncClient
from pymongo.asynchronous.database import AsyncDatabase

from app.models.appointments import AppointmentBarber
from app.models.availability import BlockCreate
from app.services import availability as av
from app.services.schedule import SHOP_TZ, local
from tests import test_appointments as appointment_tests
from tests.staff_support import text_of
from tests.test_appointments import NOW, payload
from tests.test_availability import MONDAY, book, free, next_monday, seed
from tests.test_availability import NOW as AV_NOW

# The booking API fixtures (fixed clock, fake mailer, seeded client) of test_appointments.
api = appointment_tests.api
fixed_clock = appointment_tests.fixed_clock
mailer = appointment_tests.mailer


async def _named(db: AsyncDatabase) -> None:
    await db.services.update_one({"_id": "cut"}, {"$set": {"name.hu": "Vágás"}})
    await db.services.update_one({"_id": "color"}, {"$set": {"name.hu": "Festés"}})


async def test_bundle_books_one_slot_with_summed_duration_and_price(api: AsyncClient, mongo_db):
    await _named(mongo_db)
    resp = await api.post("/api/appointments", json=payload(service_ids=["color", "cut"]))

    assert resp.status_code == 201
    body = resp.json()
    assert body["service_ids"] == ["color", "cut"] and body["service_id"] == "color"
    assert body["duration_minutes"] == 90 and body["price"] == 160.0  # amy's color is 100
    assert body["time"] == "10:00" and body["end_time"] == "11:30"
    assert body["service_name"]["hu"] == "Festés + Vágás"
    assert await mongo_db.appointments.count_documents({}) == 1

    # the whole 90 minutes are taken: a cut can't start inside them
    taken = await api.post("/api/appointments", json=payload(time="11:00"))
    assert taken.status_code == 409
    after = await api.post("/api/appointments", json=payload(time="11:30"))
    assert after.status_code == 201


async def test_old_single_service_appointments_still_read(mongo_db):
    doc = {
        "_id": "x",
        "barber_id": "amy",
        "barber_name": "amy",
        "service_id": "cut",
        "service_name": {"en": "Haircut"},
        "start": local(MONDAY, time(10)),
        "end": local(MONDAY, time(10, 30)),
        "duration_minutes": 30,
        "price_minor": 6000,
        "after_hours": False,
        "status": "confirmed",
        "customer_name": "Ion",
        "customer_phone": None,
        "source": "online",
        "created_at": NOW,
    }
    assert AppointmentBarber.from_doc(doc).service_ids == ["cut"]


@pytest.mark.parametrize(
    "service_ids",
    [[], ["cut", "cut"], ["cut", "color", "a1", "a2", "a3"], ["Cut!"]],
)
async def test_invalid_selections_are_422(api: AsyncClient, service_ids):
    resp = await api.post("/api/appointments", json=payload(service_ids=service_ids))
    assert resp.status_code == 422


async def test_every_service_must_be_offered_by_the_barber(api: AsyncClient):
    # bob offers cut but not color
    resp = await api.post(
        "/api/appointments", json=payload(barber_id="bob", service_ids=["cut", "color"])
    )
    assert resp.status_code == 404


async def test_slots_api_takes_repeated_service_ids(api: AsyncClient, mongo_db):
    day = next_monday().isoformat()  # the slots API uses the real clock
    resp = await api.get(
        "/api/barbers/amy/slots",
        params=[("service_id", "cut"), ("service_id", "color"), ("date", day)],
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["duration_minutes"] == 90
    assert {s["price"] for s in body["slots"] if s["available"]} == {160.0}

    dup = await api.get(
        "/api/barbers/amy/slots",
        params=[("service_id", "cut"), ("service_id", "cut"), ("date", day)],
    )
    assert dup.status_code == 422
    dates = await api.get(
        "/api/barbers/bob/available-dates",
        params=[("service_id", "cut"), ("service_id", "color"), ("month", "2026-12")],
    )
    assert dates.status_code == 404


async def test_bundle_needs_room_for_all_services(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    await book(mongo_db, "amy", time(10, 30), 30)

    _, cut = await av.get_day_slots(mongo_db, "amy", ["cut"], MONDAY, AV_NOW)
    _, both = await av.get_day_slots(mongo_db, "amy", ["cut", "color"], MONDAY, AV_NOW)

    assert "10:00" in free(cut)
    # 90 minutes from 9:15 or 10:00 would run into the 10:30 booking; from 9:00 they end
    # exactly when it starts
    assert "09:15" not in free(both) and "10:00" not in free(both)
    assert "09:00" in free(both) and "11:00" in free(both)


async def test_after_hours_only_when_every_service_allows_it(mongo_db: AsyncDatabase):
    await seed(mongo_db)  # cut has an after-hours price, color has none

    _, cut = await av.get_day_slots(mongo_db, "amy", ["cut"], MONDAY, AV_NOW)
    _, both = await av.get_day_slots(mongo_db, "amy", ["cut", "color"], MONDAY, AV_NOW)

    assert any(s.after_hours for s in cut)
    assert not any(s.after_hours for s in both)


async def test_a_block_on_one_service_closes_the_bundle(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    await av.create_block(
        mongo_db, BlockCreate(start_date=MONDAY, end_date=MONDAY, service_id="color")
    )

    _, cut = await av.get_day_slots(mongo_db, "amy", ["cut"], MONDAY, AV_NOW)
    _, both = await av.get_day_slots(mongo_db, "amy", ["cut", "color"], MONDAY, AV_NOW)

    assert free(cut) and not free(both)


async def test_find_staff_slot_checks_blocks_of_every_service(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    await av.create_block(
        mongo_db, BlockCreate(start_date=MONDAY, end_date=MONDAY, category="women")
    )
    services = await mongo_db.services.find({"_id": {"$in": ["cut", "color"]}}).to_list()
    at = local(MONDAY, time(10)).astimezone(SHOP_TZ)

    assert await av.find_staff_slot(mongo_db, "amy", services, at, 90, AV_NOW) is None
    cut = [s for s in services if s["_id"] == "cut"]
    assert await av.find_staff_slot(mongo_db, "amy", cut, at, 30, AV_NOW) is not None


@pytest.mark.parametrize("path", ["slots", "available-dates"])
async def test_availability_rejects_too_many_or_bad_service_ids(api: AsyncClient, path):
    extra = ("date", next_monday().isoformat()) if path == "slots" else ("month", "2026-12")
    too_many = [("service_id", f"s{i}x") for i in range(5)]
    bad = [("service_id", "cut"), ("service_id", "Cut!")]
    for params in (too_many, bad, []):
        resp = await api.get(f"/api/barbers/amy/{path}", params=[*params, extra])
        assert resp.status_code == 422, params


async def test_old_clients_may_still_send_one_service_id(api: AsyncClient):
    body = payload()
    body["service_id"] = body.pop("service_ids")[0]
    resp = await api.post("/api/appointments", json=body)
    assert resp.status_code == 201 and resp.json()["service_ids"] == ["cut"]
    both = await api.post(
        "/api/appointments", json={**payload(time="11:00"), "service_id": "color"}
    )
    assert both.status_code == 422  # never both fields


async def test_bundle_email_says_services(api: AsyncClient, mailer):
    await api.post("/api/appointments", json=payload(service_ids=["cut", "color"], lang="en"))
    await api.post("/api/appointments", json=payload(time="14:00", lang="en"))
    first, second = (text_of(m) for m in mailer.sent)
    assert "Services: " in first and "Service: " in second
