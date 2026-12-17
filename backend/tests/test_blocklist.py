"""Blocked phone numbers and email addresses: admin management and the booking check."""

from datetime import UTC, datetime, timedelta

import pytest
from bson import ObjectId

from app.cli import appointments as cli
from app.cli import build_parser
from app.models.blocklist import BlockedContactCreate
from app.services import blocklist
from tests.staff_support import Staff
from tests.test_appointments import NOW, payload

URL = "/api/staff/blocked-contacts"


@pytest.fixture(autouse=True)
def fixed_clock(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.routers.appointments.utcnow", lambda: NOW)
    monkeypatch.setattr("app.routers.staff_appointments.utcnow", lambda: NOW)


async def test_admin_blocks_lists_and_unblocks(staff: Staff):
    added = await staff.client.post(
        URL,
        json={"kind": "phone", "value": "0741 123 456", "note": "Never came"},
        headers=staff.h("root"),
    )

    assert added.status_code == 201
    body = added.json()
    assert body["value"] == "+40741123456" and body["created_by"] == "root"
    listed = await staff.client.get(URL, headers=staff.h("root"))
    assert [b["value"] for b in listed.json()] == ["+40741123456"]

    removed = await staff.client.delete(f"{URL}/{body['id']}", headers=staff.h("root"))
    assert removed.status_code == 204
    assert (await staff.client.get(URL, headers=staff.h("root"))).json() == []
    again = await staff.client.delete(f"{URL}/{body['id']}", headers=staff.h("root"))
    assert again.status_code == 404


async def test_only_admins_may_see_or_change_the_list(staff: Staff):
    assert (await staff.client.get(URL)).status_code == 401
    assert (await staff.client.get(URL, headers=staff.h("amy"))).status_code == 403
    post = await staff.client.post(
        URL, json={"kind": "email", "value": "a@example.com"}, headers=staff.h("amy")
    )
    assert post.status_code == 403
    assert await staff.db.blocked_contacts.count_documents({}) == 0


async def test_the_same_contact_twice_is_409(staff: Staff):
    first = await staff.client.post(
        URL, json={"kind": "email", "value": "Ion@Example.com"}, headers=staff.h("root")
    )
    second = await staff.client.post(
        URL, json={"kind": "email", "value": "ion@example.com"}, headers=staff.h("root")
    )

    assert first.json()["value"] == "ion@example.com"
    assert second.status_code == 409


@pytest.mark.parametrize(
    "body",
    [
        {"kind": "phone", "value": "not a phone"},
        {"kind": "email", "value": "not-an-email"},
        {"kind": "fax", "value": "0741123456"},
        {"kind": "phone", "value": "0741123456", "note": "x" * 201},
        {"kind": "phone", "value": "0741123456", "note": "a‮b"},
        {"kind": "phone", "value": "0741123456", "extra": 1},
    ],
)
async def test_invalid_entries_are_422(staff: Staff, body: dict):
    response = await staff.client.post(URL, json=body, headers=staff.h("root"))
    assert response.status_code == 422


async def test_unknown_or_malformed_ids_are_404_or_422(staff: Staff):
    missing = await staff.client.delete(f"{URL}/{'0' * 24}", headers=staff.h("root"))
    malformed = await staff.client.delete(f"{URL}/abc", headers=staff.h("root"))
    assert missing.status_code == 404 and malformed.status_code == 422


@pytest.mark.parametrize(
    ("kind", "value"),
    [("phone", "+40700000101"), ("email", "ion@example.com")],
)
async def test_blocked_customers_cannot_book_online(staff: Staff, kind: str, value: str):
    await blocklist.block(
        staff.db, BlockedContactCreate(kind=kind, value=value), datetime.now(UTC), "root"
    )

    # The form sends the phone and email as typed; both are normalized before the check.
    response = await staff.client.post("/api/appointments", json=payload())

    assert response.status_code == 403
    assert await staff.db.appointments.count_documents({}) == 0
    assert staff.mailer.sent == []


async def test_other_customers_still_book(staff: Staff):
    await blocklist.block(
        staff.db,
        BlockedContactCreate(kind="phone", value="0799 999 999"),
        datetime.now(UTC),
        "root",
    )

    response = await staff.client.post("/api/appointments", json=payload())

    assert response.status_code == 201


async def test_staff_may_still_book_a_blocked_customer_by_hand(staff: Staff):
    await blocklist.block(
        staff.db,
        BlockedContactCreate(kind="phone", value="0700 000 101"),
        datetime.now(UTC),
        "root",
    )

    response = await staff.client.post(
        "/api/staff/appointments", json=payload(customer_email=None), headers=staff.h("amy")
    )

    assert response.status_code == 201


async def test_staff_see_the_no_shows_and_the_block_of_a_customer(staff: Staff):
    api = "/api/staff/appointments"

    async def book(time: str, **over: object) -> str:
        made = await staff.client.post(api, json=payload(time=time, **over), headers=staff.h("amy"))
        assert made.status_code == 201
        return made.json()["id"]

    async def standings() -> list[tuple[int, bool]]:
        day = payload()["date"]
        rows = await staff.client.get(api, params={"from": day, "to": day}, headers=staff.h("amy"))
        return [(row["no_shows"], row["blocked"]) for row in rows.json()]

    missed = await book("10:00")
    await book("11:00", customer_email=None)  # the same phone number
    await book("12:00", customer_phone="0799 999 998")  # the same email address
    await book("13:00", customer_phone="0799 999 999", customer_email=None)  # somebody else
    assert await standings() == [(0, False)] * 4

    await staff.db.appointments.update_one(
        {"_id": ObjectId(missed)}, {"$set": {"start": NOW - timedelta(minutes=30)}}
    )
    marked = await staff.client.patch(
        f"{api}/{missed}", json={"status": "no_show"}, headers=staff.h("amy")
    )
    # Known at once, so blocking can be offered after the first time.
    assert (marked.json()["no_shows"], marked.json()["blocked"]) == (1, False)
    assert await standings() == [(1, False), (1, False), (0, False)]

    await blocklist.block(
        staff.db, BlockedContactCreate(kind="phone", value="0700 000 101"), NOW, "root"
    )
    assert await standings() == [(1, True), (1, False), (0, False)]

    # Taking a mistaken no-show back clears the count, but a block stays until it is lifted.
    undone = await staff.client.patch(
        f"{api}/{missed}", json={"status": "completed"}, headers=staff.h("amy")
    )
    assert (undone.json()["no_shows"], undone.json()["blocked"]) == (0, True)
    assert await standings() == [(0, True), (0, False), (0, False)]


async def test_blocks_end_by_themselves_after_a_year(staff: Staff):
    indexes = await staff.db.blocked_contacts.index_information()
    assert indexes["blocked_contacts_ttl"]["expireAfterSeconds"] == 365 * 24 * 60 * 60


async def test_erasing_a_customer_lifts_the_block_only_when_asked(staff: Staff):
    for kind, value in (("phone", "0700 000 101"), ("email", "ion@example.com")):
        await blocklist.block(staff.db, BlockedContactCreate(kind=kind, value=value), NOW, "root")

    async def erase(*extra: str) -> str:
        args = ["appointments", "erase", "--phone", "0700-000-101", *extra]
        return await cli.run(staff.db, build_parser().parse_args(args), staff.settings)

    assert "1 kept" in await erase()
    assert "1 would be removed" in await erase("--include-blocklist", "--dry-run")
    assert await staff.db.blocked_contacts.count_documents({}) == 2
    assert "1 removed" in await erase("--include-blocklist")
    assert [b["kind"] for b in await blocklist.list_blocked(staff.db)] == ["email"]
