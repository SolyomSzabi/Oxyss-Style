"""Staff customer search for manual bookings. 2026-12-07 is a Monday."""

from datetime import timedelta

from app.models.appointments import BarberBookingCreate, Source
from app.services import appointments as svc
from app.services import customer_data
from tests.staff_support import Staff
from tests.test_staff_appointments import NOW, body

API = "/api/staff/customers"


async def book(staff: Staff, at: str, name: str, phone: str, email: str | None = None, **over):
    fields = {**body(time=at), "customer_name": name, "customer_phone": phone, **over}
    if email:
        fields["customer_email"] = email
    data = BarberBookingCreate(**fields)
    return await svc.create_booking(staff.db, data, NOW, source=Source.BARBER)


async def search(staff: Staff, q: str, account: str = "bob"):
    return await staff.client.get(API, params={"q": q}, headers=staff.h(account))


async def test_finds_earlier_customers_by_part_of_the_name(staff: Staff):
    await book(staff, "09:00", "Szabó Péter", "0700 000 101", "old@example.com", lang="hu")
    await book(staff, "10:00", "Szabó Péter", "0700 000 101")  # newer, without email
    await book(staff, "11:00", "Ion Popescu", "0700 000 102")

    response = await search(staff, "peter")  # typed without the accent, by a colleague

    assert response.status_code == 200
    assert response.json() == [
        {"name": "Szabó Péter", "phone": "+40700000101", "email": "old@example.com", "lang": "hu"}
    ]
    assert response.headers["cache-control"] == "no-store"


async def test_one_row_per_name_and_phone_newest_first(staff: Staff):
    await book(staff, "09:00", "Ana Pop", "0700 000 101")
    await book(staff, "10:00", "ANA POP", "0700 000 101")  # same person, other spelling
    await book(staff, "11:00", "Ana Pop", "0700 000 109")  # another Ana Pop

    rows = (await search(staff, "ana p")).json()

    assert [(r["name"], r["phone"]) for r in rows] == [
        ("Ana Pop", "+40700000109"),
        ("ANA POP", "+40700000101"),
    ]


async def test_finds_by_phone_digits(staff: Staff):
    await book(staff, "09:00", "Ana Pop", "0700 000 101")
    await book(staff, "10:00", "Ion Pop", "0711 222 333")

    rows = (await search(staff, "0711 22")).json()

    assert [r["name"] for r in rows] == ["Ion Pop"]


async def test_skips_anonymized_customers_and_treats_input_as_text(staff: Staff):
    await book(staff, "09:00", "Ana Pop", "0700 000 101")
    await customer_data.purge_customer_data(staff.db, NOW + timedelta(days=400), retention_days=365)
    await book(staff, "10:00", "Ion (Nelu) Pop", "0700 000 102")

    assert (await search(staff, "ana")).json() == []
    assert [r["name"] for r in (await search(staff, "(nelu")).json()] == ["Ion (Nelu) Pop"]
    assert (await search(staff, ".*")).json() == []


async def test_search_needs_a_login_and_a_short_query(staff: Staff):
    assert (await staff.client.get(API, params={"q": "ana"})).status_code == 401
    assert (await search(staff, "a")).status_code == 422
    assert (await search(staff, "a" * 41)).status_code == 422
    assert (await search(staff, "  ")).json() == []
