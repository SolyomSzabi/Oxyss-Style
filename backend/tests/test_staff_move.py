"""Moving appointments (staff drag and drop). 2026-12-07 is a Monday; the test clock is 12-02."""

import asyncio
from datetime import date, time, timedelta

import pytest
from bson import ObjectId

from app.models.availability import BlockCreate, BreakCreate
from app.models.services import OfferSet
from app.services import availability as av
from app.services import barbers as barber_service
from app.services import catalog
from app.services.locks import barber_day_lock
from app.services.schedule import local
from tests.staff_support import Staff
from tests.test_availability import MONDAY
from tests.test_staff_appointments import NOW, body, online

API = "/api/staff/appointments"
TUESDAY = MONDAY + timedelta(days=1)


@pytest.fixture(autouse=True)
def fixed_clock(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.routers.staff_appointments.utcnow", lambda: NOW)
    monkeypatch.setattr("app.routers.appointments.utcnow", lambda: NOW)


def pos(barber: str, at: str, day: date = MONDAY) -> dict:
    return {"barber_id": barber, "date": day.isoformat(), "time": at}


async def move(staff: Staff, id_: str, who: str, target: dict, expected: dict):
    return await staff.client.post(
        f"{API}/{id_}/move",
        json={"target": target, "expected": expected},
        headers=staff.h(who),
    )


async def stored(staff: Staff, id_: str) -> dict:
    return await staff.db.appointments.find_one({"_id": ObjectId(id_)})


async def set_status(staff: Staff, id_: str, status: str) -> None:
    await staff.db.appointments.update_one({"_id": ObjectId(id_)}, {"$set": {"status": status}})


# --- moving within the own column ---------------------------------------------------


async def test_barber_moves_own_booking_thirty_minutes_earlier(staff: Staff):
    id_ = await online(staff, "amy", "10:00")
    before = await stored(staff, id_)

    response = await move(staff, id_, "amy", pos("amy", "09:30"), pos("amy", "10:00"))

    assert response.status_code == 200
    out = response.json()
    assert out["time"] == "09:30" and out["end_time"] == "10:00"
    assert out["duration_minutes"] == 30 and out["price"] == 60.0 and out["status"] == "confirmed"
    assert out["customer_phone"] == "+40700000101" and out["moved_at"] is not None
    after = await stored(staff, id_)
    assert after["start"] == local(MONDAY, time(9, 30)) and after["end"] == local(MONDAY, time(10))
    assert after["price_minor"] == before["price_minor"] == 6000
    assert after["moved_by"] == staff.accounts["amy"].id and after["moved_at"] == NOW
    assert after["moves"] == [
        {
            "barber_id": "amy",
            "start": before["start"],
            "moved_by": staff.accounts["amy"].id,
            "at": NOW,
        }
    ]
    for hidden in ("moved_by", "moved_from", "moves"):
        assert hidden not in response.text


async def test_move_may_overlap_its_own_old_time(staff: Staff):
    id_ = await online(staff, "amy", "10:00")

    response = await move(staff, id_, "amy", pos("amy", "10:15"), pos("amy", "10:00"))

    assert response.status_code == 200 and response.json()["time"] == "10:15"


async def test_move_may_end_exactly_when_the_next_booking_starts(staff: Staff):
    id_ = await online(staff, "amy", "10:00")
    await online(staff, "amy", "11:00")

    response = await move(staff, id_, "amy", pos("amy", "10:30"), pos("amy", "10:00"))

    assert response.status_code == 200 and response.json()["end_time"] == "11:00"
    clash = await move(staff, id_, "amy", pos("amy", "10:35"), pos("amy", "10:30"))
    assert clash.status_code == 409


async def test_moving_to_any_five_minute_start_and_far_dates(staff: Staff):
    id_ = await online(staff, "amy", "10:00")
    far = MONDAY + timedelta(weeks=9)  # 63 days ahead, beyond the booking horizon

    first = await move(staff, id_, "amy", pos("amy", "10:05"), pos("amy", "10:00"))
    second = await move(staff, id_, "amy", pos("amy", "10:05", far), pos("amy", "10:05"))

    assert first.status_code == 200 and second.status_code == 200
    assert second.json()["date"] == far.isoformat()


async def test_after_hours_move_keeps_the_price_but_marks_the_booking(staff: Staff):
    id_ = await online(staff, "amy", "10:00")

    response = await move(staff, id_, "amy", pos("amy", "19:40"), pos("amy", "10:00"))

    assert response.status_code == 200
    out = response.json()
    assert out["after_hours"] is True and out["price"] == 60.0 and out["end_time"] == "20:10"
    back = await move(staff, id_, "amy", pos("amy", "10:00"), pos("amy", "19:40"))
    assert back.status_code == 200 and back.json()["after_hours"] is False


# --- who may move what --------------------------------------------------------------


async def test_barber_cannot_move_a_colleagues_booking_or_into_a_colleagues_column(staff: Staff):
    mine = await online(staff, "amy", "10:00")
    theirs = await online(staff, "bob", "11:00")

    colleague = await move(staff, theirs, "amy", pos("bob", "11:30"), pos("bob", "11:00"))
    other_column = await move(staff, mine, "amy", pos("bob", "10:00"), pos("amy", "10:00"))
    pulled = await move(staff, theirs, "amy", pos("amy", "12:00"), pos("bob", "11:00"))

    assert colleague.status_code == 403 and other_column.status_code == 403
    assert pulled.status_code == 403
    assert (await stored(staff, mine))["barber_id"] == "amy"
    assert (await stored(staff, theirs))["start"] == local(MONDAY, time(11))


async def test_admin_moves_a_booking_to_a_barber_who_offers_the_service(staff: Staff):
    id_ = await online(staff, "amy", "10:00")
    # bob's own price and duration do not change a booking that already exists
    await catalog.set_offer(
        staff.db, OfferSet(barber_id="bob", service_id="cut", price="80", duration_minutes=45)
    )

    response = await move(staff, id_, "root", pos("bob", "10:30"), pos("amy", "10:00"))

    assert response.status_code == 200
    out = response.json()
    assert out["barber_id"] == "bob" and out["barber_name"] == "bob"
    assert out["duration_minutes"] == 30 and out["price"] == 60.0 and out["end_time"] == "11:00"
    doc = await stored(staff, id_)
    assert doc["moved_by"] == staff.accounts["root"].id
    assert doc["moves"][0]["barber_id"] == "amy"


async def test_admin_cannot_move_to_a_barber_without_the_offer_or_an_inactive_one(staff: Staff):
    color = (
        await staff.client.post(API, json=body(service_ids=["color"]), headers=staff.h("amy"))
    ).json()["id"]
    cut = await online(staff, "amy", "12:00")

    no_offer = await move(staff, color, "root", pos("bob", "10:00"), pos("amy", "10:00"))
    await barber_service.deactivate_barber(staff.db, "bob")
    inactive = await move(staff, cut, "root", pos("bob", "13:00"), pos("amy", "12:00"))
    unknown = await move(staff, cut, "root", pos("nobody", "13:00"), pos("amy", "12:00"))

    assert no_offer.status_code == 404 and inactive.status_code == 404
    assert unknown.status_code == 404
    assert (await stored(staff, cut))["barber_id"] == "amy"


# --- what refuses ---------------------------------------------------------------------


@pytest.mark.parametrize("status", ["completed", "cancelled", "no_show"])
async def test_finished_bookings_cannot_move(staff: Staff, status: str):
    id_ = await online(staff, "amy", "10:00")
    await set_status(staff, id_, status)

    response = await move(staff, id_, "amy", pos("amy", "11:00"), pos("amy", "10:00"))

    assert response.status_code == 409
    assert (await stored(staff, id_))["start"] == local(MONDAY, time(10))


async def test_pending_booking_can_move(staff: Staff):
    id_ = await online(staff, "amy", "10:00")
    await set_status(staff, id_, "pending")

    response = await move(staff, id_, "amy", pos("amy", "11:00"), pos("amy", "10:00"))

    assert response.status_code == 200 and response.json()["status"] == "pending"


async def test_started_booking_and_past_targets_refuse(
    staff: Staff, monkeypatch: pytest.MonkeyPatch
):
    started = await online(staff, "amy", "10:00")
    later = await online(staff, "amy", "14:00")
    monkeypatch.setattr("app.routers.staff_appointments.utcnow", lambda: local(MONDAY, time(10, 5)))

    on_going = await move(staff, started, "amy", pos("amy", "11:00"), pos("amy", "10:00"))
    into_the_past = await move(staff, later, "amy", pos("amy", "10:00"), pos("amy", "14:00"))
    just_now = await move(staff, later, "amy", pos("amy", "10:05"), pos("amy", "14:00"))
    ok = await move(staff, later, "amy", pos("amy", "10:30"), pos("amy", "14:00"))

    assert on_going.status_code == 409 and into_the_past.status_code == 409
    assert just_now.status_code == 409 and ok.status_code == 200


async def test_overlaps_breaks_and_blocked_days_refuse(staff: Staff):
    id_ = await online(staff, "amy", "10:00")
    await online(staff, "amy", "11:00")
    other = await online(staff, "amy", "15:00")
    await av.create_break(
        staff.db,
        BreakCreate(barber_id="amy", date=MONDAY, start_time=time(12), end_time=time(13)),
    )
    here = pos("amy", "10:00")

    booking = await move(staff, id_, "amy", pos("amy", "10:45"), here)
    on_break = await move(staff, id_, "amy", pos("amy", "12:30"), here)
    touching_break = await move(staff, other, "amy", pos("amy", "13:00"), pos("amy", "15:00"))
    await av.create_block(
        staff.db, BlockCreate(start_date=TUESDAY, end_date=TUESDAY, barber_id="amy")
    )
    blocked_day = await move(staff, id_, "amy", pos("amy", "10:00", TUESDAY), here)
    await av.create_block(staff.db, BlockCreate(start_date=MONDAY, end_date=MONDAY, category="men"))
    same_day = await move(staff, id_, "amy", pos("amy", "15:00"), here)

    assert booking.status_code == 409 and on_break.status_code == 409
    assert touching_break.status_code == 200
    assert blocked_day.status_code == 409 and same_day.status_code == 409


@pytest.mark.parametrize(
    ("day", "at"),
    [
        (MONDAY + timedelta(days=6), "10:00"),  # Sunday
        (MONDAY, "08:55"),  # before opening
        (MONDAY, "18:35"),  # ends after closing, and nothing was booked as after-hours
    ],
)
async def test_closed_days_and_hours_refuse(staff: Staff, day: date, at: str):
    id_ = (
        await staff.client.post(API, json=body(service_ids=["color"]), headers=staff.h("amy"))
    ).json()["id"]  # 60 minutes, no after-hours price

    response = await move(staff, id_, "amy", pos("amy", at, day), pos("amy", "10:00"))

    assert response.status_code == 409


async def test_after_hours_needs_a_price_and_a_window_to_fit(staff: Staff):
    cut = await online(staff, "amy", "10:00")
    color = (
        await staff.client.post(
            API, json=body(service_ids=["color"], time="12:00"), headers=staff.h("amy")
        )
    ).json()["id"]

    no_price = await move(staff, color, "amy", pos("amy", "19:00"), pos("amy", "12:00"))
    too_late = await move(staff, cut, "amy", pos("amy", "20:35"), pos("amy", "10:00"))
    fits = await move(staff, cut, "amy", pos("amy", "20:30"), pos("amy", "10:00"))
    saturday = MONDAY + timedelta(days=5)
    saturday_late = await move(
        staff, cut, "amy", pos("amy", "14:35", saturday), pos("amy", "20:30")
    )

    assert no_price.status_code == 409 and too_late.status_code == 409
    assert fits.status_code == 200 and saturday_late.status_code == 409


async def test_stale_expected_position_refuses(staff: Staff):
    id_ = await online(staff, "amy", "10:00")

    wrong_time = await move(staff, id_, "amy", pos("amy", "11:00"), pos("amy", "10:15"))
    wrong_day = await move(staff, id_, "amy", pos("amy", "11:00"), pos("amy", "10:00", TUESDAY))
    wrong_barber = await move(staff, id_, "root", pos("bob", "11:00"), pos("bob", "10:00"))

    assert wrong_time.status_code == 409 and wrong_day.status_code == 409
    assert wrong_barber.status_code == 409
    assert (await stored(staff, id_))["start"] == local(MONDAY, time(10))


async def test_a_held_lock_answers_409(staff: Staff):
    id_ = await online(staff, "amy", "10:00")

    async with barber_day_lock(staff.db, "amy", MONDAY):
        response = await move(staff, id_, "amy", pos("amy", "11:00"), pos("amy", "10:00"))

    assert response.status_code == 409
    assert (await stored(staff, id_))["start"] == local(MONDAY, time(10))


# --- input and access -----------------------------------------------------------------


@pytest.mark.parametrize(
    "payload",
    [
        {"target": pos("amy", "10:32"), "expected": pos("amy", "10:00")},  # not a 5-minute start
        {"target": pos("amy", "10:00"), "expected": pos("amy", "10:00")},  # nothing to move
        {"target": pos("amy", "25:00"), "expected": pos("amy", "10:00")},
        {"target": pos("NOT A SLUG", "11:00"), "expected": pos("amy", "10:00")},
        {"target": pos("amy", "11:00", date(2099, 1, 1)), "expected": pos("amy", "10:00")},
        {"target": pos("amy", "11:00")},
        {**{"target": pos("amy", "11:00"), "expected": pos("amy", "10:00")}, "status": "x"},
        {"target": {**pos("amy", "11:00"), "extra": 1}, "expected": pos("amy", "10:00")},
    ],
)
async def test_bad_bodies_are_422(staff: Staff, payload: dict):
    id_ = await online(staff, "amy", "10:00")

    response = await staff.client.post(f"{API}/{id_}/move", json=payload, headers=staff.h("amy"))

    assert response.status_code == 422
    assert (await stored(staff, id_))["start"] == local(MONDAY, time(10))


async def test_unknown_ids_are_404_and_anonymous_is_401(staff: Staff):
    good = {"target": pos("amy", "11:00"), "expected": pos("amy", "10:00")}
    auth = staff.h("amy")

    assert (
        await staff.client.post(f"{API}/{'0' * 24}/move", json=good, headers=auth)
    ).status_code == 404
    assert (
        await staff.client.post(f"{API}/nonsense/move", json=good, headers=auth)
    ).status_code == 404
    assert (await staff.client.post(f"{API}/{'0' * 24}/move", json=good)).status_code == 401


# --- races -----------------------------------------------------------------------------


async def test_two_moves_of_the_same_booking_only_one_wins(staff: Staff):
    id_ = await online(staff, "amy", "10:00")
    here = pos("amy", "10:00")

    results = await asyncio.gather(
        move(staff, id_, "amy", pos("amy", "11:00"), here),
        move(staff, id_, "amy", pos("amy", "12:00", TUESDAY), here),  # another day, other lock
        move(staff, id_, "amy", pos("amy", "13:00"), here),
    )

    assert sorted(r.status_code for r in results) == [200, 409, 409]
    assert await staff.db.appointments.count_documents({}) == 1


async def test_a_move_and_an_online_booking_for_the_same_time_only_one_wins(staff: Staff):
    id_ = await online(staff, "amy", "10:00")

    moved, booked = await asyncio.gather(
        move(staff, id_, "amy", pos("amy", "14:00"), pos("amy", "10:00")),
        staff.client.post(
            "/api/appointments",
            json={**body(time="14:00"), "customer_email": "other@example.com"},
        ),
    )

    assert sorted([moved.status_code, booked.status_code]) in ([200, 409], [201, 409])
    assert await staff.db.appointments.count_documents({"start": local(MONDAY, time(14))}) == 1


async def test_moves_are_limited_per_account(staff: Staff):
    bogus = f"{API}/{'0' * 24}/move"
    payload = {"target": pos("amy", "11:00"), "expected": pos("amy", "10:00")}

    for _ in range(60):
        response = await staff.client.post(bogus, json=payload, headers=staff.h("amy"))
        assert response.status_code == 404

    assert (await staff.client.post(bogus, json=payload, headers=staff.h("amy"))).status_code == 429
    other = await staff.client.post(bogus, json=payload, headers=staff.h("bob"))
    assert other.status_code == 404  # another account is not affected


async def test_public_responses_do_not_get_move_fields(staff: Staff):
    response = await staff.client.post(
        "/api/appointments", json={**body(), "customer_email": "x@example.com"}
    )

    assert response.status_code == 201 and "moved" not in response.text


# --- limit per appointment (each move emails the customer) -------------------------------


async def ping_pong(staff: Staff, id_: str, times: int, who: str = "amy") -> list[int]:
    codes = []
    for i in range(times):
        here, there = ("10:00", "11:00") if i % 2 == 0 else ("11:00", "10:00")
        response = await move(staff, id_, who, pos("amy", there), pos("amy", here))
        codes.append(response.status_code)
    return codes


async def test_sixth_move_within_an_hour_is_429(staff: Staff):
    id_ = await online(staff, "amy", "10:00")
    staff.mailer.sent.clear()

    codes = await ping_pong(staff, id_, 6)

    assert codes == [200] * 5 + [429]
    assert len(staff.mailer.sent) == 5  # one email per move, none for the refused one
    doc = await stored(staff, id_)
    assert len(doc["moves"]) == 5 and doc["start"] == local(MONDAY, time(11))
    refused = await move(staff, id_, "root", pos("amy", "10:00"), pos("amy", "11:00"))
    assert refused.status_code == 429 and refused.json()["detail"] == "move_limit_reached"


async def test_old_moves_do_not_count_and_the_audit_list_is_capped(
    staff: Staff, monkeypatch: pytest.MonkeyPatch
):
    id_ = await online(staff, "amy", "10:00")
    clock = NOW
    for _ in range(6):  # 6 rounds of 5 moves, each an hour apart: 30 moves in all
        clock += timedelta(hours=1, minutes=1)
        monkeypatch.setattr("app.routers.staff_appointments.utcnow", lambda c=clock: c)
        doc = await stored(staff, id_)
        at_ten = doc["start"] == local(MONDAY, time(10))
        codes = await ping_pong_from(staff, id_, 5, at_ten)
        assert codes == [200] * 5
    doc = await stored(staff, id_)
    assert len(doc["moves"]) == 20  # capped at the last 20


async def ping_pong_from(staff: Staff, id_: str, times: int, at_ten: bool) -> list[int]:
    codes = []
    for _ in range(times):
        here, there = ("10:00", "11:00") if at_ten else ("11:00", "10:00")
        response = await move(staff, id_, "amy", pos("amy", there), pos("amy", here))
        codes.append(response.status_code)
        at_ten = not at_ten
    return codes


async def test_racing_moves_to_different_days_do_not_exceed_the_limit(staff: Staff):
    """Different target days take different locks, so only the atomic filter can hold."""
    id_ = await online(staff, "amy", "10:00")
    here = pos("amy", "10:00")
    days = [MONDAY + timedelta(days=d) for d in (1, 2, 3, 4, 7, 8, 9, 10)]

    results = await asyncio.gather(
        *(move(staff, id_, "amy", pos("amy", "10:00", d), here) for d in days)
    )

    assert sorted(r.status_code for r in results).count(200) == 1  # same expected position
    assert len((await stored(staff, id_))["moves"]) == 1


async def test_the_atomic_filter_enforces_the_limit_when_the_early_check_is_stale(
    staff: Staff, monkeypatch: pytest.MonkeyPatch
):
    """Two machines read the document before either wrote: the early check passes for both."""
    from app.models.appointments import AppointmentMove
    from app.services import appointments as svc

    id_ = await online(staff, "amy", "10:00")
    await staff.db.appointments.update_one(
        {"_id": ObjectId(id_)},
        {"$set": {"moves": [{"barber_id": "amy", "start": NOW, "moved_by": "x", "at": NOW}] * 5}},
    )
    monkeypatch.setattr(svc, "_recent_moves", lambda doc, now: 0)

    with pytest.raises(svc.InvalidTransitionError):  # the stale re-check also sees 0
        await svc.move_appointment(
            staff.db,
            id_,
            AppointmentMove(target=pos("amy", "11:00"), expected=pos("amy", "10:00")),
            NOW,
            acting_barber_id=None,
            moved_by="x",
        )
    doc = await stored(staff, id_)
    assert doc["start"] == local(MONDAY, time(10)) and len(doc["moves"]) == 5


async def test_a_bundle_moves_whole_and_only_to_a_barber_offering_every_service(staff: Staff):
    bundle = (
        await staff.client.post(
            API, json=body(service_ids=["cut", "color"]), headers=staff.h("amy")
        )
    ).json()
    assert bundle["duration_minutes"] == 90

    to_bob = await move(staff, bundle["id"], "root", pos("bob", "10:00"), pos("amy", "10:00"))
    assert to_bob.status_code == 404  # bob does not offer color

    await catalog.set_offer(staff.db, OfferSet(barber_id="bob", service_id="color"))
    moved = await move(staff, bundle["id"], "root", pos("bob", "13:00"), pos("amy", "10:00"))
    assert moved.status_code == 200
    out = moved.json()
    assert out["service_ids"] == ["cut", "color"]
    assert out["time"] == "13:00" and out["end_time"] == "14:30" and out["price"] == 160.0
