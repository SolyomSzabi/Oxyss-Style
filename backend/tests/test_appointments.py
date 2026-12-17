"""Appointments against a real database. 2026-12-07 is a Monday; the test clock is 12-02."""

import asyncio
import logging
from contextlib import asynccontextmanager
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal
from email.message import EmailMessage
from types import SimpleNamespace

import pytest
from httpx import ASGITransport, AsyncClient
from pydantic import ValidationError
from pymongo.asynchronous.database import AsyncDatabase

from app.cli import appointments as appointments_cli
from app.cli import build_parser
from app.config import Settings
from app.db import get_db
from app.main import create_app
from app.models.appointments import (
    AppointmentBarber,
    AppointmentCreate,
    AppointmentUpdate,
    BarberBookingCreate,
    Source,
    Status,
)
from app.models.availability import BlockCreate, BreakCreate
from app.models.barbers import BarberCreate
from app.models.services import OfferSet, ServiceCreate
from app.ratelimit import client_ip, login_network
from app.routers.appointments import BOOKING_RATE_LIMIT
from app.services import appointments as svc
from app.services import availability as av
from app.services import barbers as barber_service
from app.services import catalog, customer_data
from app.services.email_templates import SUBJECTS
from app.services.locks import BookingBusyError, barber_day_lock
from app.services.notifications import NullMailer
from app.services.schedule import local
from tests.staff_support import text_of
from tests.test_availability import MONDAY, book, seed

NOW = local(date(2026, 12, 2), time(8))
NAMES = {"ro": "Tuns", "hu": "Hajvágás", "en": "Haircut"}


@pytest.fixture(autouse=True)
def fixed_clock(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.routers.appointments.utcnow", lambda: NOW)


class FakeMailer:
    def __init__(self, fail: bool = False) -> None:
        self.sent: list[EmailMessage] = []
        self.fail = fail

    async def send(self, msg: EmailMessage) -> None:
        if self.fail:
            raise RuntimeError("smtp down for ion@example.com")
        self.sent.append(msg)


def make_settings(settings: Settings, **extra: object) -> Settings:
    return settings.model_copy(update={"email_from": "shop@example.com", **extra})


@pytest.fixture
def mailer() -> FakeMailer:
    return FakeMailer()


def client_for(app, db: AsyncDatabase) -> AsyncClient:
    app.dependency_overrides[get_db] = lambda: db
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")


@pytest.fixture
async def api(settings: Settings, mongo_db: AsyncDatabase, mailer: FakeMailer):
    app = create_app(
        make_settings(settings, shop_phone="+40 700 000 000"), connect_db=False, mailer=mailer
    )
    async with client_for(app, mongo_db) as ac:
        await seed(mongo_db)
        yield ac


def payload(**over: object) -> dict:
    return {
        "barber_id": "amy",
        "service_ids": ["cut"],
        "date": MONDAY.isoformat(),
        "time": "10:00",
        "customer_name": "Ion Popescu",
        "customer_phone": "0700 000 101",
        "customer_email": "Ion@Example.com",
        "lang": "ro",
        **over,
    }


async def make(db: AsyncDatabase, source=Source.ONLINE, **over: object) -> dict:
    model = AppointmentCreate if source == Source.ONLINE else BarberBookingCreate
    return await svc.create_booking(db, model(**payload(**over)), NOW, source=source)


# --- API ----------------------------------------------------------------------------


async def test_booking_computes_everything_on_the_server(api: AsyncClient, mongo_db):
    resp = await api.post("/api/appointments", json=payload())

    assert resp.status_code == 201
    body = resp.json()
    assert body["time"] == "10:00" and body["end_time"] == "10:30"
    assert body["date"] == MONDAY.isoformat()
    assert body["duration_minutes"] == 30 and body["price"] == 60.0
    assert body["after_hours"] is False and body["status"] == "confirmed"
    assert body["barber_name"] == "amy"
    assert body["service_name"] == {"ro": "x", "hu": "x", "en": "x"}
    assert not [k for k in body if k.startswith("customer")]
    assert "0741" not in resp.text and "example.com" not in resp.text

    doc = await mongo_db.appointments.find_one()
    assert doc["start"].utcoffset() == timedelta(0)
    assert doc["start"] == datetime(2026, 12, 7, 8, 0, tzinfo=UTC)  # 10:00 in Bucharest
    assert doc["customer_phone"] == "+40700000101"
    assert doc["customer_email"] == "ion@example.com"
    assert doc["source"] == "online" and doc["price_minor"] == 6000


@pytest.mark.parametrize(
    "extra", [{"price": 1}, {"service_name": {"ro": "x"}}, {"duration_minutes": 5}, {"status": "x"}]
)
async def test_client_computed_fields_are_rejected(api: AsyncClient, extra):
    assert (await api.post("/api/appointments", json=payload(**extra))).status_code == 422


async def test_unknown_offers_are_404(api: AsyncClient, mongo_db):
    await barber_service.deactivate_barber(mongo_db, "bob")
    await catalog.deactivate_service(mongo_db, "color")
    cases = [
        {"barber_id": "nobody"},
        {"barber_id": "bob"},  # inactive
        {"barber_id": "bob", "service_ids": ["color"]},
        {"service_ids": ["color"], "barber_id": "amy"},  # inactive service
        {"service_ids": ["nothing"]},
    ]
    for case in cases:
        resp = await api.post("/api/appointments", json=payload(**case))
        assert resp.status_code == 404, case
        limiter_reset()
    await barber_service.create_barber(mongo_db, BarberCreate(id="cal", name="Cal"))
    resp = await api.post("/api/appointments", json=payload(barber_id="cal"))
    assert resp.status_code == 404  # not offered


async def test_unbookable_times_are_409(api: AsyncClient, mongo_db):
    await av.create_break(
        mongo_db, BreakCreate(barber_id="amy", date=MONDAY, start_time=time(12), end_time=time(13))
    )
    await av.create_block(
        mongo_db, BlockCreate(start_date=date(2026, 12, 14), end_date=date(2026, 12, 14))
    )
    await book(mongo_db, "amy", time(15), 30)
    cases = [
        {"time": "10:07"},  # off grid
        {"date": "2026-12-01"},  # past
        {"date": "2027-02-01"},  # day 61
        {"date": "2026-12-13"},  # Sunday
        {"time": "12:00"},  # break
        {"date": "2026-12-14"},  # blocked
        {"time": "15:15"},  # overlaps 15:00-15:30 with a different start
        {"time": "15:00"},  # same start
    ]
    for case in cases:
        resp = await api.post("/api/appointments", json=payload(**case))
        assert resp.status_code == 409, case
        limiter_reset()


def limiter_reset() -> None:
    from app.ratelimit import limiter

    limiter.reset()


async def test_cancelled_booking_frees_the_slot(api: AsyncClient, mongo_db):
    first = await api.post("/api/appointments", json=payload())
    assert (await api.post("/api/appointments", json=payload())).status_code == 409

    await svc.update_appointment(
        mongo_db,
        first.json()["id"],
        AppointmentUpdate(status=Status.CANCELLED),
        NOW,
        acting_barber_id=None,
    )

    assert (await api.post("/api/appointments", json=payload())).status_code == 201


async def test_after_hours_only_the_computed_slot_at_after_hours_price(api: AsyncClient):
    for t in ("19:30", "20:00", "18:45"):  # only 19:00 is the earliest free gap
        assert (await api.post("/api/appointments", json=payload(time=t))).status_code == 409
        limiter_reset()

    ok = await api.post("/api/appointments", json=payload(time="19:00"))

    assert ok.status_code == 201
    assert ok.json()["after_hours"] is True and ok.json()["price"] == 120.0


async def test_duplicate_key_race_is_409(
    api: AsyncClient, mongo_db: AsyncDatabase, monkeypatch: pytest.MonkeyPatch
):
    real = av.find_free_slot

    async def clashing(db, barber_id, service_id, start, now, duration=None):
        found = await real(db, barber_id, service_id, start, now, duration)
        await book(db, barber_id, start.timetz().replace(tzinfo=None), 30)  # lands first
        return found

    monkeypatch.setattr(av, "find_free_slot", clashing)

    resp = await api.post("/api/appointments", json=payload())

    assert resp.status_code == 409
    assert await mongo_db.appointments.count_documents({}) == 1


@pytest.mark.parametrize(
    "extra",
    [
        {"customer_name": "A"},
        {"customer_name": "x" * 81},
        {"customer_name": "Ion\r\nBcc: evil@example.com"},
        {"customer_phone": "07abc123456"},
        {"customer_phone": "12345"},
        {"customer_email": "not-an-email"},
        {"customer_email": "a@" + "b" * 250 + ".com"},
        {"note": "n" * 301},
        {"note": "bell\x07"},
        {"lang": "de"},
        {"time": "25:00"},
        {"time": "9:00"},
        {"customer_name": "Ion \u202epopescu"},  # right-to-left override
        {"customer_name": "Ion\u200bPopescu"},  # zero-width space
        {"note": "line\u2028break"},  # line separator
        {"note": "next\u0085line"},
        {"date": "9999-12-31"},
        {"date": "2000-01-01"},
    ],
)
async def test_invalid_input_is_422(api: AsyncClient, extra):
    assert (await api.post("/api/appointments", json=payload(**extra))).status_code == 422


async def test_note_may_contain_newlines_and_phones_are_normalized(api: AsyncClient, mongo_db):
    resp = await api.post(
        "/api/appointments",
        json=payload(note="line1\nline2", customer_phone="0040 (700) 000-101"),
    )
    assert resp.status_code == 201
    doc = await mongo_db.appointments.find_one()
    assert doc["note"] == "line1\nline2" and doc["customer_phone"] == "+40700000101"


async def test_booking_rate_limit(api: AsyncClient):
    per_minute = int(BOOKING_RATE_LIMIT.split("/")[0])
    assert per_minute >= 5  # families book several services in a row

    # Every attempt counts, booked (201) or not (409).
    for _ in range(per_minute):
        resp = await api.post("/api/appointments", json=payload(time="09:00"))
        assert resp.status_code in (201, 409)

    assert (await api.post("/api/appointments", json=payload(time="10:30"))).status_code == 429


# --- concurrency and locks ----------------------------------------------------------


async def _race(db: AsyncDatabase, monkeypatch: pytest.MonkeyPatch, no_lock: bool) -> int:
    await seed(db)
    await catalog.create_service(
        db,
        ServiceCreate(
            id="beard", name=NAMES, category="men", duration_minutes=45, base_price=Decimal(50)
        ),
    )
    await catalog.set_offer(db, OfferSet(barber_id="amy", service_id="beard"))
    real = av.find_free_slot

    async def slow(*args, **kwargs):
        found = await real(*args, **kwargs)
        await asyncio.sleep(0.2)
        return found

    monkeypatch.setattr(av, "find_free_slot", slow)
    if no_lock:

        @asynccontextmanager
        async def nothing(*args, **kwargs):
            yield

        monkeypatch.setattr(svc, "barber_day_lock", nothing)

    times = ["10:00", "10:15", "10:30", "10:00", "10:15"]
    results = await asyncio.gather(
        *(
            make(db, service_ids=["beard"], time=t, customer_phone=f"07000001{i:02}")
            for i, t in enumerate(times)
        ),
        return_exceptions=True,
    )
    unexpected = [
        r
        for r in results
        if isinstance(r, Exception)
        and not isinstance(r, svc.SlotUnavailableError | BookingBusyError)
    ]
    assert not unexpected
    return sum(isinstance(r, dict) for r in results)


async def test_concurrent_overlapping_bookings_only_one_wins(mongo_db, monkeypatch):
    assert await _race(mongo_db, monkeypatch, no_lock=False) == 1


@pytest.mark.xfail(strict=True, reason="proves the race test detects a missing lock")
async def test_race_without_lock_is_detected(mongo_db, monkeypatch):
    assert await _race(mongo_db, monkeypatch, no_lock=True) == 1


async def test_lock_held_blocks_second_holder(mongo_db: AsyncDatabase):
    async with barber_day_lock(mongo_db, "amy", MONDAY):
        with pytest.raises(BookingBusyError):
            async with barber_day_lock(mongo_db, "amy", MONDAY, wait=timedelta(milliseconds=120)):
                pytest.fail("should not be acquired")
        async with barber_day_lock(mongo_db, "amy", date(2026, 12, 8)):
            pass  # other day is independent
    async with barber_day_lock(mongo_db, "amy", MONDAY):
        pass  # released on exit
    assert await mongo_db.booking_locks.count_documents({}) == 0


async def test_expired_lock_is_taken_over(mongo_db: AsyncDatabase):
    key = f"amy:{MONDAY.isoformat()}"
    await mongo_db.booking_locks.insert_one(
        {"_id": key, "token": "old", "expires_at": datetime.now(UTC) - timedelta(seconds=1)}
    )
    async with barber_day_lock(mongo_db, "amy", MONDAY):
        assert (await mongo_db.booking_locks.find_one({"_id": key}))["token"] != "old"


async def test_release_with_wrong_token_is_a_noop(mongo_db: AsyncDatabase):
    key = f"amy:{MONDAY.isoformat()}"
    async with barber_day_lock(mongo_db, "amy", MONDAY):
        await mongo_db.booking_locks.update_one({"_id": key}, {"$set": {"token": "someone-else"}})
    assert (await mongo_db.booking_locks.find_one({"_id": key}))["token"] == "someone-else"


# --- email --------------------------------------------------------------------------


async def test_confirmation_email_is_sent_in_the_customers_language(
    api: AsyncClient, mailer: FakeMailer
):
    resp = await api.post("/api/appointments", json=payload(lang="hu"))

    assert resp.status_code == 201
    assert len(mailer.sent) == 1
    msg = mailer.sent[0]
    assert msg["To"] == "ion@example.com" and msg["From"] == "shop@example.com"
    assert msg["Subject"] == SUBJECTS["hu"]
    body = text_of(msg)
    assert "2026. december 7., hétfő, 10:00" in body and "60 RON" in body
    assert "+40 700 000 000" in body
    html = msg.get_body(("html",)).get_content()
    assert "2026. december 7., hétfő, 10:00" in html and 'href="tel:+40700000000"' in html
    for text in (body, html):
        assert "Ion" not in text and "Popescu" not in text  # no visitor-typed text in emails
    (ics,) = msg.iter_attachments()
    assert ics.get_content_type() == "text/calendar" and ics.get_filename() == "oxyss.ics"
    event = ics.get_content()
    assert f"UID:{resp.json()['id']}@oxyss" in event
    assert "DTSTART:20261207T080000Z" in event and "DTEND:20261207T083000Z" in event


async def test_email_omits_phone_line_when_unset(
    settings: Settings, mongo_db: AsyncDatabase, mailer: FakeMailer
):
    app = create_app(make_settings(settings), connect_db=False, mailer=mailer)
    async with client_for(app, mongo_db) as ac:
        await seed(mongo_db)
        assert (await ac.post("/api/appointments", json=payload(lang="en"))).status_code == 201
    msg = mailer.sent[0]
    assert "call" not in text_of(msg) and "tel:" not in msg.get_body(("html",)).get_content()


async def test_email_disabled_uses_null_mailer(settings: Settings, mongo_db: AsyncDatabase):
    app = create_app(settings, connect_db=False)
    assert isinstance(app.state.mailer, NullMailer)
    async with client_for(app, mongo_db) as ac:
        await seed(mongo_db)
        assert (await ac.post("/api/appointments", json=payload())).status_code == 201


async def test_failing_mailer_does_not_break_booking(
    settings: Settings, mongo_db: AsyncDatabase, caplog: pytest.LogCaptureFixture
):
    app = create_app(make_settings(settings), connect_db=False, mailer=FakeMailer(fail=True))
    async with client_for(app, mongo_db) as ac:
        await seed(mongo_db)
        with caplog.at_level(logging.ERROR):
            resp = await ac.post("/api/appointments", json=payload())
    assert resp.status_code == 201
    assert await mongo_db.appointments.count_documents({}) == 1
    assert "example.com" not in caplog.text and resp.json()["id"] in caplog.text


# --- service level: transitions, barber bookings, purge -----------------------------


async def test_barber_may_change_only_own_appointments(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    doc = await make(mongo_db)
    id_ = str(doc["_id"])
    cancel = AppointmentUpdate(status="cancelled")

    with pytest.raises(svc.NotAllowedError):
        await svc.update_appointment(mongo_db, id_, cancel, NOW, acting_barber_id="someone-else")
    assert (await mongo_db.appointments.find_one({"_id": doc["_id"]}))["status"] == "confirmed"

    own = await svc.update_appointment(
        mongo_db, id_, cancel, NOW, acting_barber_id=doc["barber_id"]
    )
    assert own["status"] == "cancelled"


async def test_status_transitions(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    doc = await make(mongo_db)
    id_ = str(doc["_id"])
    after_start = local(MONDAY, time(11))

    with pytest.raises(svc.InvalidTransitionError):  # not started yet
        await svc.update_appointment(
            mongo_db, id_, AppointmentUpdate(status="completed"), NOW, acting_barber_id=None
        )
    done = await svc.update_appointment(
        mongo_db, id_, AppointmentUpdate(status="completed"), after_start, acting_barber_id=None
    )
    assert done["status"] == "completed"
    with pytest.raises(svc.InvalidTransitionError):
        await svc.update_appointment(
            mongo_db, id_, AppointmentUpdate(status="cancelled"), NOW, acting_barber_id=None
        )

    other = await make(mongo_db, time="12:30", customer_phone="0722 000 000")
    oid = str(other["_id"])
    await svc.update_appointment(
        mongo_db, oid, AppointmentUpdate(status="cancelled"), NOW, acting_barber_id=None
    )
    for target in ("confirmed", "pending", "completed"):
        with pytest.raises(svc.InvalidTransitionError):
            await svc.update_appointment(
                mongo_db, oid, AppointmentUpdate(status=target), NOW, acting_barber_id=None
            )

    with pytest.raises(svc.AppointmentNotFoundError):
        await svc.update_appointment(
            mongo_db, "nope", AppointmentUpdate(status="cancelled"), NOW, acting_barber_id=None
        )


async def test_pending_transitions(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    doc = await make(mongo_db)
    await mongo_db.appointments.update_one({"_id": doc["_id"]}, {"$set": {"status": "pending"}})
    with pytest.raises(svc.InvalidTransitionError):
        await svc.update_appointment(
            mongo_db,
            str(doc["_id"]),
            AppointmentUpdate(status="completed"),
            local(MONDAY, time(11)),
            acting_barber_id=None,
        )
    ok = await svc.update_appointment(
        mongo_db, str(doc["_id"]), AppointmentUpdate(status="confirmed"), NOW, acting_barber_id=None
    )
    assert ok["status"] == "confirmed"


async def test_no_show_only_after_start_and_can_only_be_taken_back(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    doc = await make(mongo_db)
    id_ = str(doc["_id"])
    no_show = AppointmentUpdate(status="no_show")

    with pytest.raises(svc.InvalidTransitionError):  # not started yet
        await svc.update_appointment(mongo_db, id_, no_show, NOW, acting_barber_id=None)
    after = local(MONDAY, time(11))
    done = await svc.update_appointment(mongo_db, id_, no_show, after, acting_barber_id=None)
    assert done["status"] == "no_show"
    for target in ("confirmed", "pending", "cancelled"):
        with pytest.raises(svc.InvalidTransitionError):
            await svc.update_appointment(
                mongo_db, id_, AppointmentUpdate(status=target), after, acting_barber_id=None
            )
    with pytest.raises(svc.InvalidTransitionError):  # a finished appointment is not shortened
        await svc.update_appointment(
            mongo_db, id_, AppointmentUpdate(duration_minutes=15), NOW, acting_barber_id=None
        )
    undone = await svc.update_appointment(  # marked by mistake
        mongo_db, id_, AppointmentUpdate(status="completed"), after, acting_barber_id=None
    )
    assert undone["status"] == "completed"


async def test_pending_cannot_become_no_show(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    doc = await make(mongo_db)
    await mongo_db.appointments.update_one({"_id": doc["_id"]}, {"$set": {"status": "pending"}})
    with pytest.raises(svc.InvalidTransitionError):
        await svc.update_appointment(
            mongo_db,
            str(doc["_id"]),
            AppointmentUpdate(status="no_show"),
            local(MONDAY, time(11)),
            acting_barber_id=None,
        )


async def test_duration_can_only_be_shortened(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    doc = await make(mongo_db)  # 30 minutes
    id_ = str(doc["_id"])

    short = await svc.update_appointment(
        mongo_db, id_, AppointmentUpdate(duration_minutes=15), NOW, acting_barber_id=None
    )

    assert short["duration_minutes"] == 15
    assert short["end"] - short["start"] == timedelta(minutes=15)
    for bad in (30, 20):
        with pytest.raises(svc.InvalidTransitionError):
            await svc.update_appointment(
                mongo_db, id_, AppointmentUpdate(duration_minutes=bad), NOW, acting_barber_id=None
            )
    with pytest.raises(ValidationError):
        AppointmentUpdate(duration_minutes=17)
    with pytest.raises(ValidationError):
        AppointmentUpdate(duration_minutes=10)


class _MovedAfterRead:
    """Stands in for db.appointments: after the service has read the document, another
    request moves it (new start time and barber), before the update is applied."""

    def __init__(self, real) -> None:
        self._real = real

    async def find_one(self, *args, **kwargs):
        doc = await self._real.find_one(*args, **kwargs)
        await self._real.update_one(
            {"_id": doc["_id"]},
            {"$set": {"start": doc["start"] + timedelta(minutes=15), "barber_id": "bob"}},
        )
        return doc

    def __getattr__(self, name: str):
        return getattr(self._real, name)


async def test_shortening_an_appointment_that_was_just_moved_conflicts(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    doc = await make(mongo_db)
    racing = SimpleNamespace(appointments=_MovedAfterRead(mongo_db.appointments))

    with pytest.raises(svc.InvalidTransitionError, match="concurrently"):
        await svc.update_appointment(
            racing,
            str(doc["_id"]),
            AppointmentUpdate(duration_minutes=15),
            NOW,
            acting_barber_id=None,
        )

    stored = await mongo_db.appointments.find_one({"_id": doc["_id"]})
    assert stored["duration_minutes"] == 30  # the shortening was not applied


async def test_barber_booking_allows_no_email_shorter_duration_and_ignores_limit(
    mongo_db: AsyncDatabase,
):
    await seed(mongo_db)
    first = await make(mongo_db, Source.BARBER, customer_email=None, duration_minutes=15)
    assert first["source"] == "barber" and first["customer_email"] is None
    assert first["end"] - first["start"] == timedelta(minutes=15)
    await make(mongo_db, Source.BARBER, time="10:15", customer_email=None)  # frees up at 10:15
    with pytest.raises(ValueError, match="shortened"):
        await make(mongo_db, Source.BARBER, time="11:00", duration_minutes=45)

    listed = await svc.list_appointments(
        mongo_db, "amy", *av.day_bounds(MONDAY), status=Status.CONFIRMED
    )
    assert [d["start"] for d in listed] == sorted(d["start"] for d in listed) and len(listed) == 2
    assert AppointmentBarber.from_doc(listed[0]).customer_phone == "+40700000101"


async def test_purge_anonymizes_old_appointments_only(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    old = await make(mongo_db, note="hello")
    recent = await make(mongo_db, date="2026-12-21")
    now = local(date(2027, 12, 15), time(12))  # cutoff 2026-12-15

    assert await customer_data.purge_customer_data(mongo_db, now, 365, dry_run=True) == 1
    assert (await mongo_db.appointments.find_one({"_id": old["_id"]}))["customer_phone"]

    assert await customer_data.purge_customer_data(mongo_db, now, 365) == 1
    assert await customer_data.purge_customer_data(mongo_db, now, 365) == 0

    gone = await mongo_db.appointments.find_one({"_id": old["_id"]})
    assert gone["customer_name"] == "" and gone["anonymized_at"] == now
    assert gone["customer_phone"] is None and gone["customer_email"] is None
    assert gone["note"] is None
    assert gone["price_minor"] == 6000 and gone["status"] == "confirmed"
    assert "anonymized_at" not in await mongo_db.appointments.find_one({"_id": recent["_id"]})
    assert AppointmentBarber.from_doc(gone).customer_phone is None


async def test_cli_list_and_cancel(mongo_db: AsyncDatabase, settings: Settings):
    await seed(mongo_db)
    doc = await make(mongo_db)
    parser = build_parser()

    args = parser.parse_args(["appointments", "list", "amy", "--date", "2026-12-07"])
    out = await appointments_cli.run(mongo_db, args, settings)
    assert str(doc["_id"]) in out and "10:00-10:30" in out

    args = parser.parse_args(["appointments", "cancel", str(doc["_id"])])
    assert "cancelled" in await appointments_cli.run(mongo_db, args, settings)
    assert (await mongo_db.appointments.find_one())["status"] == "cancelled"

    # purge reads the retention setting from the environment
    args = parser.parse_args(["appointments", "purge", "--dry-run"])
    assert args.dry_run is True


# --- hardening from the security review ---------------------------------------------


async def test_validation_errors_do_not_echo_personal_data(api: AsyncClient):
    resp = await api.post(
        "/api/appointments",
        json=payload(customer_email="secret-person.example.com", customer_phone="call-me-maybe"),
    )

    assert resp.status_code == 422
    assert "secret-person" not in resp.text and "call-me-maybe" not in resp.text
    assert all(set(err) == {"loc", "msg", "type"} for err in resp.json()["detail"])


async def test_far_dates_on_availability_endpoints_are_empty_not_500(api: AsyncClient):
    slots = await api.get(
        "/api/barbers/amy/slots", params={"service_id": "cut", "date": "9999-12-31"}
    )
    dates = await api.get(
        "/api/barbers/amy/available-dates", params={"service_id": "cut", "month": "9999-12"}
    )

    assert slots.status_code == 200 and slots.json()["slots"] == []
    assert dates.status_code == 200 and dates.json()["dates"] == []


def fake_request(*, behind_fly: bool, header: str | None, host: str | None):
    settings = SimpleNamespace(behind_fly_proxy=behind_fly)
    return SimpleNamespace(
        app=SimpleNamespace(state=SimpleNamespace(settings=settings)),
        headers={"fly-client-ip": header} if header else {},
        client=SimpleNamespace(host=host) if host else None,
    )


@pytest.mark.parametrize(
    ("behind_fly", "header", "host", "key"),
    [
        (True, "203.0.113.7", "10.0.0.1", "203.0.113.7"),  # on Fly: trust Fly's header
        (False, "203.0.113.7", "10.0.0.1", "10.0.0.1"),  # elsewhere: header is spoofable
        (True, None, "10.0.0.1", "10.0.0.1"),
        (True, "2001:db8:1:2:aaaa::1", None, "2001:db8:1:2::/64"),  # IPv6 grouped by /64
        (True, "2001:db8:1:2:bbbb::9", None, "2001:db8:1:2::/64"),
        (True, "not-an-ip", None, "unknown"),
        (False, None, None, "unknown"),
    ],
)
def test_rate_limit_key(behind_fly, header, host, key):
    request = fake_request(behind_fly=behind_fly, header=header, host=host)

    assert client_ip(request) == key


@pytest.mark.parametrize(
    ("header", "key"),
    [
        ("203.0.113.7", "203.0.113.7"),
        ("2001:db8:1:2:aaaa::1", "2001:db8:1::/48"),  # one routed /48 is one login key
        ("2001:db8:1:ffff::9", "2001:db8:1::/48"),
    ],
)
def test_login_counters_group_ipv6_by_48(header, key):
    request = fake_request(behind_fly=True, header=header, host=None)

    assert login_network(request) == key


# --- erasure on request (GDPR) ------------------------------------------------------


async def test_erase_customer_data_on_request(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    past = await make(mongo_db)  # 0700 000 101 / ion@example.com, Monday 10:00
    upcoming = await make(mongo_db, date="2026-12-21")
    other = await make(
        mongo_db, time="12:00", customer_phone="0722 000 000", customer_email="ana@example.com"
    )
    now = local(MONDAY, time(12))  # after the first booking, before the second

    dry = await customer_data.erase_customer_data(mongo_db, now, phone="+40700000101", dry_run=True)
    assert (dry.anonymized, dry.cancelled) == (2, 1)
    assert (await mongo_db.appointments.find_one({"_id": past["_id"]}))["customer_phone"]

    result = await customer_data.erase_customer_data(mongo_db, now, phone="0700-000-101")

    assert (result.anonymized, result.cancelled) == (2, 1)
    gone = await mongo_db.appointments.find_one({"_id": past["_id"]})
    assert gone["customer_phone"] is None and gone["customer_email"] is None
    assert gone["customer_name"] == "" and gone["status"] == "confirmed"  # history kept
    assert (await mongo_db.appointments.find_one({"_id": upcoming["_id"]}))["status"] == "cancelled"
    kept = await mongo_db.appointments.find_one({"_id": other["_id"]})
    assert kept["customer_email"] == "ana@example.com" and "anonymized_at" not in kept
    again = await customer_data.erase_customer_data(mongo_db, now, phone="0700000101")
    assert (again.anonymized, again.cancelled) == (0, 0)


async def test_erase_by_email_is_case_insensitive(mongo_db: AsyncDatabase):
    await seed(mongo_db)
    await make(mongo_db)

    result = await customer_data.erase_customer_data(mongo_db, NOW, email="  ION@Example.COM ")

    assert result.anonymized == 1 and result.cancelled == 1


@pytest.mark.parametrize("kwargs", [{}, {"phone": "not a phone"}, {"phone": "", "email": ""}])
async def test_erase_requires_a_valid_identifier(mongo_db: AsyncDatabase, kwargs: dict):
    with pytest.raises(ValueError):
        await customer_data.erase_customer_data(mongo_db, NOW, **kwargs)


def test_cli_erase_parser():
    args = build_parser().parse_args(
        ["appointments", "erase", "--phone", "0700 000 101", "--dry-run"]
    )

    assert (args.command, args.phone, args.email, args.dry_run) == (
        "erase",
        "0700 000 101",
        None,
        True,
    )


async def test_cli_list_shows_anonymized_appointments(mongo_db: AsyncDatabase, settings: Settings):
    await seed(mongo_db)
    await make(mongo_db)
    await customer_data.erase_customer_data(mongo_db, NOW, phone="0700 000 101")
    args = build_parser().parse_args(["appointments", "list", "amy", "--date", "2026-12-07"])

    out = await appointments_cli.run(mongo_db, args, settings)

    assert "(anonymized)" in out and "+40700000101" not in out
