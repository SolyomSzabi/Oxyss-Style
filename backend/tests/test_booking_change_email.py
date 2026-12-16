"""The email a customer gets when staff move their appointment."""

import logging
import re
from datetime import time

import pytest
from pymongo.asynchronous.database import AsyncDatabase

from app.config import Settings
from app.services.email_templates import CHANGE_SUBJECTS, SUBJECTS
from app.services.notifications import send_booking_change
from app.services.schedule import local
from tests.staff_support import FakeMailer, Staff, text_of
from tests.test_availability import MONDAY
from tests.test_staff_appointments import API, NOW, body
from tests.test_staff_move import move, pos


@pytest.fixture(autouse=True)
def fixed_clock(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.routers.staff_appointments.utcnow", lambda: NOW)


async def book(staff: Staff, **over: object) -> str:
    response = await staff.client.post(API, json=body(**over), headers=staff.h("amy"))
    assert response.status_code == 201
    staff.mailer.sent.clear()  # the confirmation is not what these tests are about
    return response.json()["id"]


async def test_customer_gets_the_change_email_in_the_booking_language(staff: Staff):
    id_ = await book(staff, customer_email="Ion@Example.com", lang="hu")

    response = await move(staff, id_, "amy", pos("amy", "11:30"), pos("amy", "10:00"))

    assert response.status_code == 200
    assert len(staff.mailer.sent) == 1
    msg = staff.mailer.sent[0]
    assert msg["To"] == "ion@example.com" and msg["From"] == "shop@example.com"
    assert msg["Subject"] == CHANGE_SUBJECTS["hu"] != SUBJECTS["hu"]
    text = text_of(msg)
    assert "2026. december 7., hétfő, 11:30" in text and "10:00" not in text
    assert "60 RON" in text and "amy" in text
    assert "Ion" not in text and "Popescu" not in text  # nothing the customer typed


async def test_the_email_names_the_new_barber_and_every_language_has_a_subject(staff: Staff):
    id_ = await book(staff, customer_email="ion@example.com", lang="ro")

    await move(staff, id_, "root", pos("bob", "10:00"), pos("amy", "10:00"))

    msg = staff.mailer.sent[0]
    assert msg["Subject"] == "Programarea ta la Oxyss a fost modificată"
    assert re.search(r"Stilist: +bob", text_of(msg))
    assert CHANGE_SUBJECTS["en"] == "Your Oxyss appointment has been changed"
    assert CHANGE_SUBJECTS["hu"] == "Foglalásod az Oxyss-nál módosult"


async def test_moving_back_sends_another_email(staff: Staff):
    id_ = await book(staff, customer_email="ion@example.com", lang="en")

    await move(staff, id_, "amy", pos("amy", "11:00"), pos("amy", "10:00"))
    await move(staff, id_, "amy", pos("amy", "10:00"), pos("amy", "11:00"))

    assert [m["Subject"] for m in staff.mailer.sent] == [CHANGE_SUBJECTS["en"]] * 2
    assert "Monday, 7 December 2026, 10:00" in text_of(staff.mailer.sent[1])


async def test_no_email_without_an_address_or_for_a_refused_move(staff: Staff):
    no_address = await book(staff)
    with_address = await book(staff, customer_email="ion@example.com", time="12:00")

    ok = await move(staff, no_address, "amy", pos("amy", "11:00"), pos("amy", "10:00"))
    clash = await move(staff, with_address, "amy", pos("amy", "11:00"), pos("amy", "12:00"))

    assert ok.status_code == 200 and clash.status_code == 409
    assert staff.mailer.sent == []


def _doc(**over: object) -> dict:
    return {
        "_id": "abc123",
        "lang": "ro",
        "start": local(MONDAY, time(10)),
        "service_name": {"ro": "Tuns", "hu": "Hajvágás", "en": "Haircut"},
        "barber_name": "Amy",
        "price_minor": 6000,
        "customer_email": "ion@example.com",
        **over,
    }


async def test_nothing_is_sent_after_anonymisation_or_without_a_sender(
    settings: Settings, mongo_db: AsyncDatabase
):
    db = mongo_db
    mailer = FakeMailer()
    configured = settings.model_copy(update={"email_from": "shop@example.com"})

    await send_booking_change(mailer, _doc(anonymized_at=NOW), configured, db)
    await send_booking_change(mailer, _doc(customer_email=None), configured, db)
    await send_booking_change(mailer, _doc(), settings.model_copy(update={"email_from": None}), db)
    assert mailer.sent == []

    await send_booking_change(mailer, _doc(), configured, db)
    assert len(mailer.sent) == 1


async def test_failure_is_logged_by_id_without_the_address(
    settings: Settings, caplog: pytest.LogCaptureFixture, mongo_db: AsyncDatabase
):
    class Failing:
        async def send(self, msg) -> None:
            raise RuntimeError("smtp refused ion@example.com")

    configured = settings.model_copy(update={"email_from": "shop@example.com"})

    with caplog.at_level(logging.ERROR):
        await send_booking_change(Failing(), _doc(), configured, mongo_db)  # must not raise

    assert "abc123" in caplog.text and "RuntimeError" in caplog.text
    assert "example.com" not in caplog.text
