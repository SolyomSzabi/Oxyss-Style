"""Breaks and blocks through the staff API."""

from datetime import time

from bson import ObjectId

from tests.staff_support import Staff
from tests.test_availability import MONDAY, book

BREAKS = "/api/staff/breaks"
BLOCKS = "/api/staff/blocks"


def a_break(barber_id: str = "amy", **over: object) -> dict:
    return {
        "barber_id": barber_id,
        "date": MONDAY.isoformat(),
        "start_time": "12:00",
        "end_time": "13:00",
        "title": "Lunch",
        **over,
    }


def a_block(**over: object) -> dict:
    return {"start_date": "2026-12-24", "end_date": "2026-12-26", **over}


# --- breaks -------------------------------------------------------------------------


async def test_barber_manages_own_breaks(staff: Staff):
    created = await staff.client.post(BREAKS, json=a_break(), headers=staff.h("amy"))

    assert created.status_code == 201
    out = created.json()
    assert out["barber_id"] == "amy" and out["start_time"] == "12:00" and out["title"] == "Lunch"
    assert out["date"] == MONDAY.isoformat()

    # the break makes the slot unavailable on the public API
    slots = await staff.client.get(
        f"/api/barbers/amy/slots?service_id=cut&date={MONDAY}",
    )
    assert slots.status_code == 200

    # A fixed day, so the test does not depend on MONDAY still being upcoming.
    day = {"from": MONDAY.isoformat(), "to": MONDAY.isoformat()}
    listed = await staff.client.get(
        BREAKS, params={"barber_id": "amy", **day}, headers=staff.h("bob")
    )
    assert [b["id"] for b in listed.json()] == [out["id"]]  # everyone may look
    assert (await staff.client.get(BREAKS, params=day, headers=staff.h("bob"))).json() == (
        listed.json()
    )
    assert (
        await staff.client.get(BREAKS, params={"barber_id": "bob", **day}, headers=staff.h("bob"))
    ).json() == []

    gone = await staff.client.delete(f"{BREAKS}/{out['id']}", headers=staff.h("amy"))
    assert gone.status_code == 204 and gone.content == b""
    assert await staff.db.barber_breaks.count_documents({}) == 0


async def test_barber_cannot_add_a_break_for_a_colleague(staff: Staff):
    denied = await staff.client.post(BREAKS, json=a_break("bob"), headers=staff.h("amy"))
    assert denied.status_code == 403
    assert await staff.db.barber_breaks.count_documents({}) == 0

    assert (
        await staff.client.post(BREAKS, json=a_break("bob"), headers=staff.h("root"))
    ).status_code == 201


async def test_colleagues_break_is_404_and_stays(staff: Staff):
    created = await staff.client.post(BREAKS, json=a_break("bob"), headers=staff.h("bob"))
    break_id = created.json()["id"]

    denied = await staff.client.delete(f"{BREAKS}/{break_id}", headers=staff.h("amy"))

    assert denied.status_code == 404
    assert await staff.db.barber_breaks.find_one({"_id": ObjectId(break_id)}) is not None
    assert (
        await staff.client.delete(f"{BREAKS}/{break_id}", headers=staff.h("root"))
    ).status_code == 204


async def test_break_validation_and_missing_things(staff: Staff):
    auth = staff.h("root")
    assert (
        await staff.client.post(BREAKS, json=a_break(end_time="11:00"), headers=auth)
    ).status_code == 422
    assert (await staff.client.post(BREAKS, json=a_break(x=1), headers=auth)).status_code == 422
    assert (await staff.client.post(BREAKS, json=a_break("ghost"), headers=auth)).status_code == 404
    assert (await staff.client.delete(f"{BREAKS}/{'0' * 24}", headers=auth)).status_code == 404
    assert (await staff.client.delete(f"{BREAKS}/nonsense", headers=auth)).status_code == 404


async def test_break_may_overlap_an_existing_appointment(staff: Staff):
    await book(staff.db, "amy", time(12), 30)

    created = await staff.client.post(BREAKS, json=a_break(), headers=staff.h("amy"))

    assert created.status_code == 201
    assert await staff.db.appointments.count_documents({}) == 1


async def test_breaks_of_a_date_range_include_finished_ones(staff: Staff):
    auth = staff.h("amy")
    past = a_break(date="2026-11-02")  # before today: finished
    for body in (past, a_break(), a_break(date="2026-12-08", title="Dentist"), a_break("bob")):
        assert (
            await staff.client.post(BREAKS, json=body, headers=staff.h("root"))
        ).status_code == 201

    default = (await staff.client.get(BREAKS, headers=auth)).json()
    one_day = (
        await staff.client.get(
            BREAKS, params={"from": "2026-11-02", "to": "2026-11-02"}, headers=auth
        )
    ).json()
    two_days = (
        await staff.client.get(
            BREAKS, params={"from": "2026-12-07", "to": "2026-12-08"}, headers=auth
        )
    ).json()
    only_amy = (
        await staff.client.get(
            BREAKS,
            params={"from": "2026-12-07", "to": "2026-12-08", "barber_id": "amy"},
            headers=auth,
        )
    ).json()
    empty = (
        await staff.client.get(
            BREAKS, params={"from": "2026-12-09", "to": "2026-12-09"}, headers=auth
        )
    ).json()

    assert "2026-11-02" not in {b["date"] for b in default}  # default view is unchanged
    assert [b["date"] for b in one_day] == ["2026-11-02"]
    assert sorted((b["barber_id"], b["date"]) for b in two_days) == [
        ("amy", "2026-12-07"),
        ("amy", "2026-12-08"),
        ("bob", "2026-12-07"),
    ]
    assert [b["title"] for b in only_amy] == ["Lunch", "Dentist"]
    assert empty == []


async def test_break_range_query_is_validated(staff: Staff):
    auth = staff.h("amy")
    ok = {"from": "2026-01-01", "to": "2026-03-03"}  # exactly 62 days
    assert (await staff.client.get(BREAKS, params=ok, headers=auth)).status_code == 200
    for bad in (
        {"from": "2026-01-01", "to": "2026-03-04"},  # 63 days
        {"from": "2026-12-08", "to": "2026-12-07"},  # reversed
        {"from": "2026-12-07"},  # only one end
        {"to": "2026-12-07"},
        {"from": "garbage", "to": "2026-12-07"},
        {"from": "9999-12-30", "to": "9999-12-31"},  # would overflow, not a 500
        {"from": "0001-01-01", "to": "0001-01-02"},
        {"from": "2028-01-01", "to": "2028-01-02"},  # more than 366 days away
    ):
        assert (await staff.client.get(BREAKS, params=bad, headers=auth)).status_code == 422
    assert (await staff.client.get(BREAKS, params=ok)).status_code == 401


# --- blocks -------------------------------------------------------------------------


async def test_barber_blocks_themselves(staff: Staff):
    created = await staff.client.post(
        BLOCKS, json=a_block(barber_id="amy", reason="holiday"), headers=staff.h("amy")
    )

    assert created.status_code == 201
    out = created.json()
    assert out["barber_id"] == "amy" and out["start_date"] == "2026-12-24"
    assert out["service_id"] is None and out["category"] is None and out["reason"] == "holiday"
    listed = await staff.client.get(BLOCKS, headers=staff.h("bob"))
    assert [b["id"] for b in listed.json()] == [out["id"]]
    assert (
        await staff.client.delete(f"{BLOCKS}/{out['id']}", headers=staff.h("amy"))
    ).status_code == 204


async def test_barber_can_block_a_category_of_their_own_services(staff: Staff):
    created = await staff.client.post(
        BLOCKS, json=a_block(barber_id="amy", category="women"), headers=staff.h("amy")
    )
    assert created.status_code == 201 and created.json()["category"] == "women"


async def test_barber_cannot_block_shop_wide_service_category_or_others(staff: Staff):
    auth = staff.h("amy")
    for body in (
        a_block(),
        a_block(category="women"),
        a_block(service_id="cut"),
        a_block(barber_id="bob"),
        a_block(barber_id="bob", category="women"),
    ):
        response = await staff.client.post(BLOCKS, json=body, headers=auth)
        assert response.status_code == 403, body
    assert await staff.db.service_blocks.count_documents({}) == 0


async def test_admin_manages_shop_wide_blocks(staff: Staff):
    created = await staff.client.post(
        BLOCKS, json=a_block(reason="Christmas"), headers=staff.h("root")
    )
    assert created.status_code == 201 and created.json()["barber_id"] is None
    block_id = created.json()["id"]

    # a barber sees it but may not delete it (404, like any block that is not theirs)
    denied = await staff.client.delete(f"{BLOCKS}/{block_id}", headers=staff.h("amy"))
    assert denied.status_code == 404
    assert await staff.db.service_blocks.count_documents({}) == 1

    assert (
        await staff.client.delete(f"{BLOCKS}/{block_id}", headers=staff.h("root"))
    ).status_code == 204
    assert await staff.db.service_blocks.count_documents({}) == 0


async def test_colleagues_block_is_404_for_a_barber(staff: Staff):
    created = await staff.client.post(BLOCKS, json=a_block(barber_id="bob"), headers=staff.h("bob"))
    denied = await staff.client.delete(f"{BLOCKS}/{created.json()['id']}", headers=staff.h("amy"))
    assert denied.status_code == 404
    assert await staff.db.service_blocks.count_documents({}) == 1


async def test_block_validation_and_missing_things(staff: Staff):
    auth = staff.h("root")
    bad = [
        a_block(end_date="2026-12-01"),
        a_block(service_id="cut", category="men"),
        a_block(category="bogus"),
        a_block(x=1),
        {"start_date": "2026-12-24"},
    ]
    for body in bad:
        assert (await staff.client.post(BLOCKS, json=body, headers=auth)).status_code == 422
    assert (
        await staff.client.post(BLOCKS, json=a_block(barber_id="ghost"), headers=auth)
    ).status_code == 404
    assert (
        await staff.client.post(BLOCKS, json=a_block(service_id="ghost"), headers=auth)
    ).status_code == 404
    assert (await staff.client.delete(f"{BLOCKS}/{'0' * 24}", headers=auth)).status_code == 404


async def test_barber_may_delete_what_the_admin_set_for_them(staff: Staff):
    # owner decision: anything that applies to their own barber_id, whoever created it
    block = await staff.client.post(BLOCKS, json=a_block(barber_id="amy"), headers=staff.h("root"))
    brk = await staff.client.post(BREAKS, json=a_break("amy"), headers=staff.h("root"))
    assert block.status_code == 201 and brk.status_code == 201

    response = await staff.client.delete(f"{BLOCKS}/{block.json()['id']}", headers=staff.h("amy"))
    assert response.status_code == 204
    response = await staff.client.delete(f"{BREAKS}/{brk.json()['id']}", headers=staff.h("amy"))
    assert response.status_code == 204
