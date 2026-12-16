"""Staff appointments: who sees and changes what. 2026-12-07 is a Monday."""

from datetime import date, time

import pytest
from bson import ObjectId

from app.models.appointments import AppointmentCreate, Source
from app.services import appointments as svc
from app.services.schedule import local
from tests.staff_support import Staff, text_of
from tests.test_availability import MONDAY

NOW = local(date(2026, 12, 2), time(8))
API = "/api/staff/appointments"


@pytest.fixture(autouse=True)
def fixed_clock(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.routers.staff_appointments.utcnow", lambda: NOW)


def body(**over: object) -> dict:
    return {
        "barber_id": "amy",
        "service_ids": ["cut"],
        "date": MONDAY.isoformat(),
        "time": "10:00",
        "customer_name": "Ion Popescu",
        "customer_phone": "0700 000 101",
        **over,
    }


async def online(staff: Staff, barber_id: str, at: str = "10:00") -> str:
    fields = {**body(barber_id=barber_id, time=at), "customer_email": "a@example.com"}
    data = AppointmentCreate(**fields)
    doc = await svc.create_booking(staff.db, data, NOW, source=Source.ONLINE)
    return str(doc["_id"])


def params(**q: str) -> dict:
    return {"from": MONDAY.isoformat(), "to": MONDAY.isoformat(), **q}


# --- listing ------------------------------------------------------------------------


async def test_every_barber_sees_all_appointments_with_contacts(staff: Staff):
    await online(staff, "amy", "10:00")
    await online(staff, "bob", "11:00")

    response = await staff.client.get(API, params=params(), headers=staff.h("amy"))

    assert response.status_code == 200
    rows = response.json()
    assert [(r["barber_id"], r["time"]) for r in rows] == [("amy", "10:00"), ("bob", "11:00")]
    assert rows[1]["customer_phone"] == "+40700000101"
    assert rows[1]["customer_email"] == "a@example.com"
    assert rows[1]["customer_name"] == "Ion Popescu"
    assert response.headers["cache-control"] == "no-store"
    assert "created_by" not in response.text


async def test_list_filters_and_range(staff: Staff):
    first = await online(staff, "amy", "10:00")
    await online(staff, "bob", "11:00")
    await staff.client.patch(f"{API}/{first}", json={"status": "cancelled"}, headers=staff.h("amy"))

    only_bob = await staff.client.get(API, params=params(barber_id="bob"), headers=staff.h("amy"))
    cancelled = await staff.client.get(
        API, params=params(status="cancelled"), headers=staff.h("bob")
    )
    other_day = await staff.client.get(
        API, params={"from": "2026-12-08", "to": "2026-12-09"}, headers=staff.h("amy")
    )
    spanning = await staff.client.get(
        API, params={"from": "2026-12-01", "to": "2026-12-31"}, headers=staff.h("amy")
    )

    assert [r["barber_id"] for r in only_bob.json()] == ["bob"]
    assert [r["id"] for r in cancelled.json()] == [first]
    assert other_day.json() == []
    assert len(spanning.json()) == 2


@pytest.mark.parametrize(
    "query",
    [
        {"from": "2026-12-08", "to": "2026-12-07"},  # reversed
        {"from": "2026-01-01", "to": "2026-03-04"},  # 63 days
        {"from": "2026-12-01"},  # missing to
        {"from": "garbage", "to": "2026-12-01"},
        {"from": "2026-12-01", "to": "2026-12-02", "status": "bogus"},
        {"from": "2026-12-01", "to": "2026-12-02", "barber_id": "NOT A SLUG"},
        {"from": "9999-12-30", "to": "9999-12-31"},  # would overflow, not a 500
        {"from": "0001-01-01", "to": "0001-01-02"},
        {"from": "2026-12-01", "to": "2028-01-01"},  # too far ahead (and too long)
    ],
)
async def test_list_rejects_bad_queries(staff: Staff, query: dict):
    response = await staff.client.get(API, params=query, headers=staff.h("amy"))
    assert response.status_code == 422


async def test_list_accepts_the_longest_range(staff: Staff):
    query = {"from": "2026-01-01", "to": "2026-03-03"}  # exactly 62 days
    assert (await staff.client.get(API, params=query, headers=staff.h("amy"))).status_code == 200


# --- changing -----------------------------------------------------------------------


async def test_barber_changes_own_appointment_but_not_a_colleague(staff: Staff):
    mine = await online(staff, "amy", "10:00")
    theirs = await online(staff, "bob", "11:00")

    ok = await staff.client.patch(
        f"{API}/{mine}", json={"duration_minutes": 15}, headers=staff.h("amy")
    )
    denied = await staff.client.patch(
        f"{API}/{theirs}", json={"status": "cancelled"}, headers=staff.h("amy")
    )

    assert ok.status_code == 200 and ok.json()["duration_minutes"] == 15
    assert ok.json()["end_time"] == "10:15" and ok.json()["customer_phone"]
    assert denied.status_code == 403
    doc = await staff.db.appointments.find_one({"_id": ObjectId(theirs)})
    assert doc["status"] == "confirmed" and doc["duration_minutes"] == 30


async def test_admin_changes_anyones_appointment(staff: Staff):
    theirs = await online(staff, "bob", "11:00")

    response = await staff.client.patch(
        f"{API}/{theirs}", json={"status": "cancelled"}, headers=staff.h("root")
    )

    assert response.status_code == 200 and response.json()["status"] == "cancelled"


async def test_patch_errors(staff: Staff):
    mine = await online(staff, "amy")
    auth = staff.h("amy")

    assert (await staff.client.patch(f"{API}/{'0' * 24}", json={}, headers=auth)).status_code == 404
    assert (await staff.client.patch(f"{API}/nonsense", json={}, headers=auth)).status_code == 404
    for bad in ({"status": "bogus"}, {"extra": 1}, {"duration_minutes": 17}):
        assert (
            await staff.client.patch(f"{API}/{mine}", json=bad, headers=auth)
        ).status_code == 422
    # not started yet -> cannot complete; too long -> cannot extend
    completed = await staff.client.patch(
        f"{API}/{mine}", json={"status": "completed"}, headers=auth
    )
    extended = await staff.client.patch(
        f"{API}/{mine}", json={"duration_minutes": 60}, headers=auth
    )
    no_show = await staff.client.patch(f"{API}/{mine}", json={"status": "no_show"}, headers=auth)
    assert completed.status_code == 409 and extended.status_code == 409
    assert no_show.status_code == 409  # the appointment has not started yet
    await staff.client.patch(f"{API}/{mine}", json={"status": "cancelled"}, headers=auth)
    revived = await staff.client.patch(f"{API}/{mine}", json={"status": "confirmed"}, headers=auth)
    assert revived.status_code == 409


# --- manual booking -----------------------------------------------------------------


async def test_barber_books_for_self(staff: Staff):
    response = await staff.client.post(API, json=body(), headers=staff.h("amy"))

    assert response.status_code == 201
    out = response.json()
    assert out["source"] == "barber" and out["status"] == "confirmed"
    assert out["customer_phone"] == "+40700000101" and out["customer_email"] is None
    assert out["time"] == "10:00" and out["price"] == 60.0
    doc = await staff.db.appointments.find_one({"_id": ObjectId(out["id"])})
    assert doc["created_by"] == staff.accounts["amy"].id and doc["source"] == "barber"
    assert staff.mailer.sent == []  # no email address, no confirmation


async def test_barber_cannot_book_for_a_colleague_but_admin_can(staff: Staff):
    denied = await staff.client.post(API, json=body(barber_id="bob"), headers=staff.h("amy"))
    assert denied.status_code == 403
    assert await staff.db.appointments.count_documents({}) == 0

    allowed = await staff.client.post(API, json=body(barber_id="bob"), headers=staff.h("root"))
    assert allowed.status_code == 201
    doc = await staff.db.appointments.find_one({})
    assert doc["created_by"] == staff.accounts["root"].id and doc["barber_id"] == "bob"


async def test_manual_booking_with_email_sends_the_same_confirmation(staff: Staff):
    response = await staff.client.post(
        API, json=body(customer_email="Ion@Example.com", lang="hu"), headers=staff.h("amy")
    )

    assert response.status_code == 201
    assert len(staff.mailer.sent) == 1
    msg = staff.mailer.sent[0]
    assert msg["To"] == "ion@example.com" and msg["From"] == "shop@example.com"
    assert "2026. december 7., hétfő, 10:00" in text_of(msg)


async def test_manual_booking_errors(staff: Staff):
    auth = staff.h("amy")
    assert (await staff.client.post(API, json=body(), headers=auth)).status_code == 201

    taken = await staff.client.post(API, json=body(), headers=auth)
    no_offer = await staff.client.post(
        API, json=body(service_ids=["color"], barber_id="bob"), headers=staff.h("bob")
    )
    longer = await staff.client.post(
        API, json=body(time="12:00", duration_minutes=60), headers=auth
    )
    shorter = await staff.client.post(
        API, json=body(time="12:00", duration_minutes=15), headers=auth
    )
    odd = await staff.client.post(API, json=body(duration_minutes=17), headers=auth)
    extra = await staff.client.post(API, json=body(status="completed"), headers=auth)

    assert taken.status_code == 409
    assert no_offer.status_code == 404
    assert longer.status_code == 422 and "shortened" in longer.json()["detail"]
    assert shorter.status_code == 201 and shorter.json()["duration_minutes"] == 15
    assert odd.status_code == 422 and extra.status_code == 422


async def test_unauthenticated_cannot_book_manually(staff: Staff):
    assert (await staff.client.post(API, json=body())).status_code == 401
    assert await staff.db.appointments.count_documents({}) == 0


# --- the public API still hides contacts --------------------------------------------


async def test_public_endpoints_never_return_contact_details(staff: Staff, monkeypatch):
    monkeypatch.setattr("app.routers.appointments.utcnow", lambda: NOW)
    created = await staff.client.post(
        API, json=body(customer_email="secret.person@example.com"), headers=staff.h("amy")
    )
    assert created.status_code == 201
    public = await staff.client.post(
        "/api/appointments",
        json={**body(time="11:00"), "customer_email": "other.person@example.com"},
    )
    assert public.status_code == 201

    texts = [public.text]
    for path in (
        "/api/barbers",
        "/api/barbers/amy",
        "/api/services",
        "/api/barbers/amy/services",
        f"/api/barbers/amy/slots?service_id=cut&date={MONDAY}",
        "/api/barbers/amy/available-dates?service_id=cut&month=2026-12",
    ):
        texts.append((await staff.client.get(path)).text)
    for text in texts:
        for needle in ("700000101", "secret.person", "other.person", "Popescu"):
            assert needle not in text


async def test_manual_booking_is_limited_per_account(staff: Staff):
    for _ in range(30):
        response = await staff.client.post(API, json=body(), headers=staff.h("amy"))
        assert response.status_code in (201, 409)

    assert (await staff.client.post(API, json=body(), headers=staff.h("amy"))).status_code == 429
    # another account is not affected, and neither are the other staff routes
    other = await staff.client.post(API, json=body(barber_id="bob"), headers=staff.h("bob"))
    assert other.status_code == 201
    assert (await staff.client.get(API, params=params(), headers=staff.h("amy"))).status_code == 200


# --- past days complete themselves --------------------------------------------------


async def test_opening_the_calendar_completes_earlier_days_only(
    staff: Staff, monkeypatch: pytest.MonkeyPatch
):
    monday = await online(staff, "amy", "10:00")
    missed = await online(staff, "amy", "11:00")
    pending = await online(staff, "amy", "12:00")
    for id_, status in ((missed, "no_show"), (pending, "pending")):
        await staff.db.appointments.update_one({"_id": ObjectId(id_)}, {"$set": {"status": status}})

    async def statuses(now) -> dict[str, str]:
        monkeypatch.setattr("app.routers.staff_appointments.utcnow", lambda: now)
        rows = await staff.client.get(API, params=params(), headers=staff.h("amy"))
        return {row["id"]: row["status"] for row in rows.json()}

    # Late the same evening nothing changes: staff may still mark who did not come.
    untouched = {monday: "confirmed", missed: "no_show", pending: "pending"}
    assert await statuses(local(MONDAY, time(23, 59))) == untouched

    # After midnight, shop time, only the confirmed one is completed.
    tuesday = local(date(2026, 12, 8), time(0, 1))
    assert await statuses(tuesday) == {**untouched, monday: "completed"}
    doc = await staff.db.appointments.find_one({"_id": ObjectId(monday)})
    assert doc["auto_completed_at"] == tuesday

    # Somebody remembers the next day that the customer never came.
    fixed = await staff.client.patch(
        f"{API}/{monday}", json={"status": "no_show"}, headers=staff.h("amy")
    )
    assert fixed.status_code == 200 and fixed.json()["status"] == "no_show"
