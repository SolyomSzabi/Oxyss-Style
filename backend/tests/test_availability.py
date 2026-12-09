"""Availability against a real database. 2026-12-07 is a Monday."""

from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal

import pytest
from httpx import AsyncClient
from pydantic import ValidationError
from pymongo.asynchronous.database import AsyncDatabase

from app.cli import build_parser
from app.models.availability import BlockCreate, BreakCreate
from app.models.barbers import BarberCreate
from app.models.services import OfferSet, ServiceCreate
from app.services import availability as av
from app.services import barbers as barber_service
from app.services import catalog
from app.services.schedule import SHOP_TZ, local

MONDAY = date(2026, 12, 7)
NOW = local(date(2026, 12, 1), time(8))
NAME = {"ro": "x", "hu": "x", "en": "x"}


async def seed(db: AsyncDatabase) -> None:
    for barber_id in ("amy", "bob"):
        await barber_service.create_barber(db, BarberCreate(id=barber_id, name=barber_id))
    await catalog.create_service(
        db,
        ServiceCreate(
            id="cut",
            name=NAME,
            category="men",
            duration_minutes=30,
            base_price=Decimal(60),
            after_hours_price=Decimal(120),
        ),
    )
    await catalog.create_service(
        db,
        ServiceCreate(
            id="color", name=NAME, category="women", duration_minutes=60, base_price=Decimal(90)
        ),
    )
    for barber_id in ("amy", "bob"):
        await catalog.set_offer(db, OfferSet(barber_id=barber_id, service_id="cut"))
    await catalog.set_offer(db, OfferSet(barber_id="amy", service_id="color", price="100"))


async def book(db: AsyncDatabase, barber_id: str, at: time, minutes: int, status="confirmed"):
    start = local(MONDAY, at)
    await db.appointments.insert_one(
        {
            "barber_id": barber_id,
            "start": start,
            "end": start + timedelta(minutes=minutes),
            "status": status,
        }
    )


def free(slots) -> list[str]:
    return [s.start.astimezone(SHOP_TZ).strftime("%H:%M") for s in slots if s.available]


async def test_appointments_and_breaks_make_slots_busy(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    await book(mongo_db, "amy", time(9), 30)
    await book(mongo_db, "amy", time(10), 30, status="cancelled")
    await book(mongo_db, "bob", time(11), 30)
    await av.create_break(
        mongo_db,
        BreakCreate(barber_id="amy", date=MONDAY, start_time=time(12), end_time=time(13)),
    )

    _, slots = await av.get_day_slots(mongo_db, "amy", ["cut"], MONDAY, NOW)

    available = free(slots)
    assert "09:00" not in available and "09:15" not in available  # overlap 09:00-09:30
    assert "09:30" in available
    assert "10:00" in available  # cancelled appointments free the slot
    assert "11:00" in available  # another barber's appointment
    assert "12:00" not in available and "13:00" in available


async def test_no_show_appointment_keeps_its_slot_busy(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    await book(mongo_db, "amy", time(9), 30, status="no_show")

    _, slots = await av.get_day_slots(mongo_db, "amy", ["cut"], MONDAY, NOW)

    assert "09:00" not in free(slots)


async def test_after_hours_slot_uses_after_hours_price(mongo_db: AsyncDatabase):
    await seed(mongo_db)

    offer, slots = await av.get_day_slots(mongo_db, "amy", ["cut"], MONDAY, NOW)
    late = [s for s in slots if s.after_hours]

    assert len(late) == 1
    assert av.slot_price_minor(offer, late[0]) == 12000
    assert av.slot_price_minor(offer, slots[0]) == 6000
    _, color_slots = await av.get_day_slots(mongo_db, "amy", ["color"], MONDAY, NOW)
    assert not any(s.after_hours for s in color_slots)  # no after-hours price set


async def test_barber_duration_override_changes_grid(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    await catalog.set_offer(
        mongo_db, OfferSet(barber_id="bob", service_id="cut", duration_minutes=60)
    )

    _, amy = await av.get_day_slots(mongo_db, "amy", ["cut"], MONDAY, NOW)
    _, bob = await av.get_day_slots(mongo_db, "bob", ["cut"], MONDAY, NOW)

    assert [s for s in free(amy) if s < "19:00"][-1] == "18:30"
    assert [s for s in free(bob) if s < "19:00"][-1] == "18:00"


@pytest.mark.parametrize(
    ("block", "blocked"),
    [
        ({"category": "women"}, {"color"}),
        ({"service_id": "cut"}, {"cut"}),
        ({"barber_id": "amy"}, {"cut", "color"}),
        ({"barber_id": "bob", "category": "men"}, set()),
        ({}, {"cut", "color"}),
    ],
)
async def test_blocks_close_matching_services(mongo_db: AsyncDatabase, block: dict, blocked: set):
    await seed(mongo_db)
    await av.create_block(
        mongo_db, BlockCreate(start_date=MONDAY, end_date=MONDAY + timedelta(days=2), **block)
    )

    for service_id in ("cut", "color"):
        _, slots = await av.get_day_slots(mongo_db, "amy", [service_id], MONDAY, NOW)
        assert (slots == []) is (service_id in blocked), service_id
    # The day after the block is bookable again.
    _, after = await av.get_day_slots(mongo_db, "amy", ["color"], MONDAY + timedelta(days=3), NOW)
    assert after


async def test_available_dates_skip_closed_full_and_blocked_days(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    await av.create_block(
        mongo_db,
        BlockCreate(start_date=date(2026, 12, 24), end_date=date(2026, 12, 26), category="women"),
    )
    # Fill Saturday 12th completely with breaks.
    await av.create_break(
        mongo_db,
        BreakCreate(
            barber_id="amy", date=date(2026, 12, 12), start_time=time(9), end_time=time(13)
        ),
    )

    dates = await av.get_available_dates(mongo_db, "amy", ["color"], 2026, 12, NOW)

    assert date(2026, 12, 1) in dates  # today, before opening time
    assert all(d.weekday() != 6 for d in dates)  # Sundays closed
    assert date(2026, 12, 12) not in dates  # full
    assert not {date(2026, 12, 24), date(2026, 12, 25), date(2026, 12, 26)} & set(dates)
    assert date(2026, 12, 23) in dates and date(2026, 12, 28) in dates


async def test_find_free_slot(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    await book(mongo_db, "amy", time(9), 30)
    cut = await av.get_bundle(mongo_db, "amy", ["cut"])

    found = await av.find_free_slot(
        mongo_db, "amy", cut, local(MONDAY, time(9, 30)).astimezone(UTC), NOW
    )

    assert found is not None
    assert found[1].start == local(MONDAY, time(9, 30))
    assert await av.find_free_slot(mongo_db, "amy", cut, local(MONDAY, time(9)), NOW) is None
    assert await av.find_free_slot(mongo_db, "amy", cut, local(MONDAY, time(9, 7)), NOW) is None
    late = await av.find_free_slot(mongo_db, "amy", cut, local(MONDAY, time(19)), NOW)
    assert late is not None and late[1].after_hours


async def test_find_staff_slot_ignores_the_moved_appointment_only(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    await book(mongo_db, "amy", time(10), 30)
    await book(mongo_db, "amy", time(11), 30)
    own = (await mongo_db.appointments.find_one({"start": local(MONDAY, time(10))}))["_id"]
    service = await catalog.get_service(mongo_db, "cut")
    start = local(MONDAY, time(10, 15))

    assert await av.find_staff_slot(mongo_db, "amy", [service], start, 30, NOW) is None
    slot = await av.find_staff_slot(mongo_db, "amy", [service], start, 30, NOW, exclude_id=own)
    assert slot is not None and slot.start == start
    clash = local(MONDAY, time(10, 45))  # overlaps the 11:00 booking, which still counts
    assert (
        await av.find_staff_slot(mongo_db, "amy", [service], clash, 30, NOW, exclude_id=own) is None
    )


async def test_find_staff_slot_refuses_blocked_days_and_breaks(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    service = await catalog.get_service(mongo_db, "cut")
    await av.create_break(
        mongo_db, BreakCreate(barber_id="amy", date=MONDAY, start_time=time(12), end_time=time(13))
    )
    at = local(MONDAY, time(12, 30))
    assert await av.find_staff_slot(mongo_db, "amy", [service], at, 30, NOW) is None
    assert await av.find_staff_slot(mongo_db, "bob", [service], at, 30, NOW) is not None

    await av.create_block(mongo_db, BlockCreate(start_date=MONDAY, end_date=MONDAY, category="men"))
    assert await av.find_staff_slot(mongo_db, "bob", [service], at, 30, NOW) is None


async def test_unknown_offer_raises(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    await barber_service.deactivate_barber(mongo_db, "bob")

    for barber_id, service_id in [("bob", "cut"), ("amy", "nothing"), ("bob", "color")]:
        with pytest.raises(av.OfferNotFoundError):
            await av.get_day_slots(mongo_db, barber_id, [service_id], MONDAY, NOW)


async def test_breaks_and_blocks_crud(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    brk = await av.create_break(
        mongo_db,
        BreakCreate(barber_id="amy", date=MONDAY, start_time=time(12), end_time=time(13)),
    )
    block = await av.create_block(mongo_db, BlockCreate(start_date=MONDAY, end_date=MONDAY))

    assert [b["_id"] for b in await av.list_breaks(mongo_db, "amy", NOW)] == [brk["_id"]]
    assert [b["_id"] for b in await av.list_blocks(mongo_db, MONDAY)] == [block["_id"]]
    assert await av.list_blocks(mongo_db, MONDAY + timedelta(days=1)) == []
    assert await av.delete_break(mongo_db, str(brk["_id"])) is True
    assert await av.delete_break(mongo_db, str(brk["_id"])) is False
    assert await av.delete_block(mongo_db, "not-an-id") is False
    with pytest.raises(av.OfferNotFoundError):
        await av.create_break(
            mongo_db,
            BreakCreate(barber_id="nobody", date=MONDAY, start_time=time(12), end_time=time(13)),
        )
    with pytest.raises(av.OfferNotFoundError):
        await av.create_block(
            mongo_db, BlockCreate(start_date=MONDAY, end_date=MONDAY, service_id="nothing")
        )


# --- HTTP ---------------------------------------------------------------------------


def next_monday() -> date:
    today = datetime.now(SHOP_TZ).date()
    return today + timedelta(days=7 - today.weekday())


async def test_slots_endpoint(api_client: AsyncClient, mongo_db: AsyncDatabase):
    await seed(mongo_db)
    day = next_monday()

    response = await api_client.get(
        "/api/barbers/amy/slots", params={"service_id": "color", "date": day.isoformat()}
    )

    assert response.status_code == 200
    body = response.json()
    assert (body["date"], body["duration_minutes"]) == (day.isoformat(), 60)
    assert body["slots"][0] == {
        "time": "09:00",
        "available": True,
        "after_hours": False,
        "price": 100.0,
    }


async def test_available_dates_endpoint(api_client: AsyncClient, mongo_db: AsyncDatabase):
    await seed(mongo_db)
    day = next_monday()

    response = await api_client.get(
        "/api/barbers/amy/available-dates",
        params={"service_id": "cut", "month": day.strftime("%Y-%m")},
    )

    assert response.status_code == 200
    assert day.isoformat() in response.json()["dates"]


async def test_endpoints_404_when_not_offered(api_client: AsyncClient, mongo_db: AsyncDatabase):
    await seed(mongo_db)
    day = next_monday().isoformat()

    for barber_id, service_id in [("bob", "color"), ("nobody", "cut")]:
        response = await api_client.get(
            f"/api/barbers/{barber_id}/slots", params={"service_id": service_id, "date": day}
        )
        assert response.status_code == 404


@pytest.mark.parametrize(
    ("path", "params"),
    [
        ("slots", {"service_id": "cut", "date": "2026-13-01"}),
        ("slots", {"service_id": "Cut!", "date": "2026-12-07"}),
        ("slots", {"service_id": "cut"}),
        ("available-dates", {"service_id": "cut", "month": "2026-13"}),
        ("available-dates", {"service_id": "cut", "month": "26-12"}),
    ],
)
async def test_endpoints_validate_params(api_client: AsyncClient, path: str, params: dict):
    response = await api_client.get(f"/api/barbers/amy/{path}", params=params)

    assert response.status_code == 422


async def test_breaks_are_not_public(api_client: AsyncClient):
    assert (await api_client.get("/api/barbers/amy/breaks")).status_code == 404
    assert (await api_client.post("/api/breaks", json={})).status_code == 404


# --- validation ---------------------------------------------------------------------


@pytest.mark.parametrize(
    "overrides",
    [
        {"end_time": "12:00"},
        {"end_time": "11:00"},
        {"title": ""},
        {"title": "x" * 81},
        {"barber_id": "Bad"},
        {"extra": 1},
    ],
)
def test_break_validation(overrides: dict):
    base = {"barber_id": "amy", "date": "2026-12-07", "start_time": "12:00", "end_time": "13:00"}
    with pytest.raises(ValidationError):
        BreakCreate(**{**base, **overrides})


@pytest.mark.parametrize(
    "overrides",
    [
        {"end_date": "2026-12-06"},
        {"end_date": "2027-12-08"},  # 367 days inclusive
        {"service_id": "cut", "category": "men"},
        {"category": "pets"},
        {"reason": "x" * 201},
        {"extra": 1},
    ],
)
def test_block_validation(overrides: dict):
    base = {"start_date": "2026-12-07", "end_date": "2026-12-08"}
    with pytest.raises(ValidationError):
        BlockCreate(**{**base, **overrides})


def test_cli_block_service_and_category_are_exclusive():
    with pytest.raises(SystemExit):
        build_parser().parse_args(
            [
                "blocks",
                "add",
                "--from",
                "2026-12-24",
                "--to",
                "2026-12-26",
                "--service",
                "cut",
                "--category",
                "men",
            ]
        )
