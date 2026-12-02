"""Daily caps on customer emails: per address and in total, shared through MongoDB."""

import asyncio
import logging
from datetime import UTC, datetime, time

import pytest
from pydantic import SecretStr
from pymongo.asynchronous.database import AsyncDatabase

from app.config import Settings
from app.services import email_quota
from app.services.email_quota import QuotaLimit, reserve
from app.services.notifications import send_booking_confirmation
from app.services.schedule import local
from tests.staff_support import FakeMailer, make_staff
from tests.test_availability import MONDAY
from tests.test_staff_appointments import API, NOW, body

DAY = local(MONDAY, time(12))


def limited(
    settings: Settings, *, total: int = 500, per_address: int = 10, reserve: int = 0
) -> Settings:
    return settings.model_copy(
        update={
            "email_daily_limit": total,
            "email_per_address_daily_limit": per_address,
            "email_staff_reserve": reserve,
        }
    )


async def test_the_eleventh_email_to_one_address_is_refused(
    settings: Settings, mongo_db: AsyncDatabase
):
    results = [
        await reserve(mongo_db, settings, "Ion@Example.com", DAY, staff=True) for _ in range(11)
    ]

    assert results == [None] * 10 + [QuotaLimit.ADDRESS]
    assert await reserve(mongo_db, settings, "other@example.com", DAY, staff=True) is None
    # a refused email did not use up a slot of the total
    total = await mongo_db.email_quota.find_one({"_id": f"total:{MONDAY.isoformat()}"})
    assert total["count"] == 11


async def test_the_total_limit_blocks_every_address_and_gives_the_address_slot_back(
    settings: Settings, mongo_db: AsyncDatabase
):
    small = limited(settings, total=2)

    assert await reserve(mongo_db, small, "a@example.com", DAY, staff=True) is None
    assert await reserve(mongo_db, small, "b@example.com", DAY, staff=True) is None
    assert await reserve(mongo_db, small, "c@example.com", DAY, staff=True) is QuotaLimit.TOTAL

    key = email_quota.address_key(small, "c@example.com")
    counter = await mongo_db.email_quota.find_one({"_id": f"addr:{MONDAY.isoformat()}:{key}"})
    assert counter["count"] == 0


async def test_counters_are_per_shop_local_day(settings: Settings, mongo_db: AsyncDatabase):
    small = limited(settings, total=1, per_address=1)
    # 22:30 UTC in summer is already the next day in Bucharest (UTC+3)
    late = datetime(2026, 7, 1, 21, 30, tzinfo=UTC)
    next_morning = datetime(2026, 7, 2, 7, 0, tzinfo=UTC)

    assert await reserve(mongo_db, small, "a@example.com", late, staff=True) is None
    assert (
        await reserve(mongo_db, small, "a@example.com", next_morning, staff=True)
        is QuotaLimit.ADDRESS
    )
    assert await reserve(mongo_db, small, "a@example.com", DAY, staff=True) is None  # another day


async def test_concurrent_reservations_never_exceed_the_limit(
    settings: Settings, mongo_db: AsyncDatabase
):
    small = limited(settings, total=7, per_address=5)

    same = await asyncio.gather(
        *(reserve(mongo_db, small, "a@example.com", DAY, staff=True) for _ in range(20))
    )
    assert same.count(None) == 5

    many = await asyncio.gather(
        *(reserve(mongo_db, small, f"u{i}@example.com", DAY, staff=True) for i in range(20))
    )
    assert many.count(None) == 2  # 7 in total, 5 already used
    total = await mongo_db.email_quota.find_one({"_id": f"total:{MONDAY.isoformat()}"})
    assert total["count"] == 7


async def test_only_a_keyed_hash_of_the_address_is_stored(
    settings: Settings, mongo_db: AsyncDatabase
):
    await reserve(mongo_db, settings, "Ion@Example.com", DAY, staff=True)

    docs = await mongo_db.email_quota.find().to_list(length=None)
    assert len(docs) == 2
    assert "ion" not in str(docs).lower() and "example.com" not in str(docs)
    assert all(d["expires_at"] > DAY for d in docs)
    assert email_quota.address_key(settings, "ion@example.com") == email_quota.address_key(
        settings, " ION@example.com "
    )
    other = settings.model_copy(
        update={"jwt_secret": SecretStr("another-secret-that-is-32-characters-x")}
    )
    assert email_quota.address_key(other, "ion@example.com") != email_quota.address_key(
        settings, "ion@example.com"
    )


async def test_the_ttl_index_exists(mongo_db: AsyncDatabase):
    info = await mongo_db.email_quota.index_information()
    assert info["email_quota_ttl"]["expireAfterSeconds"] == 0


def _doc(**over: object) -> dict:
    return {
        "_id": "abc123",
        "lang": "en",
        "start": DAY,
        "service_name": {"ro": "Tuns", "hu": "Hajvágás", "en": "Haircut"},
        "barber_name": "Amy",
        "price_minor": 6000,
        "customer_email": "ion@example.com",
        **over,
    }


async def test_a_blocked_email_is_skipped_and_logged_without_the_address(
    settings: Settings, mongo_db: AsyncDatabase, caplog: pytest.LogCaptureFixture
):
    mailer = FakeMailer()
    configured = limited(settings, per_address=1).model_copy(update={"email_from": "s@example.com"})

    with caplog.at_level(logging.WARNING):
        await send_booking_confirmation(mailer, _doc(), configured, mongo_db)
        await send_booking_confirmation(mailer, _doc(), configured, mongo_db)

    assert len(mailer.sent) == 1
    assert "abc123" in caplog.text and "per-address" in caplog.text
    assert "example.com" not in caplog.text and "ion@" not in caplog.text


async def test_booking_still_succeeds_when_the_email_is_skipped(
    settings: Settings, mongo_db: AsyncDatabase, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr("app.routers.staff_appointments.utcnow", lambda: NOW)
    staff = await make_staff(settings, mongo_db, email_per_address_daily_limit=1)
    async with staff.client:
        for at in ("10:00", "11:00"):
            response = await staff.client.post(
                API,
                json=body(time=at, customer_email="ion@example.com"),
                headers=staff.h("amy"),
            )
            assert response.status_code == 201

    assert len(staff.mailer.sent) == 1


@pytest.mark.parametrize("field", ["email_daily_limit", "email_per_address_daily_limit"])
@pytest.mark.parametrize("value", [0, -1, 1_000_000])
def test_limits_must_be_positive_and_bounded(settings: Settings, field: str, value: int):
    with pytest.raises(ValueError):
        Settings(**{**settings.model_dump(), "mongo_url": "mongodb://x", field: value})


# --- staff reserve ---------------------------------------------------------------------


async def test_public_emails_stop_at_the_limit_minus_the_staff_reserve(
    settings: Settings, mongo_db: AsyncDatabase
):
    small = limited(settings, total=5, reserve=2)

    public = [
        await reserve(mongo_db, small, f"u{i}@example.com", DAY, staff=False) for i in range(5)
    ]
    assert public == [None] * 3 + [QuotaLimit.PUBLIC] * 2

    staff = [await reserve(mongo_db, small, f"s{i}@example.com", DAY, staff=True) for i in range(3)]
    assert staff == [None, None, QuotaLimit.TOTAL]
    # refused reservations left no slot behind
    counters = {d["_id"].split(":")[0]: d["count"] async for d in mongo_db.email_quota.find()}
    assert counters["public"] == 3 and counters["total"] == 5


async def test_staff_emails_keep_working_while_the_public_share_is_used_up(
    settings: Settings, mongo_db: AsyncDatabase
):
    small = limited(settings, total=4, reserve=1)
    for i in range(3):
        assert await reserve(mongo_db, small, f"u{i}@example.com", DAY, staff=False) is None

    assert await reserve(mongo_db, small, "late@example.com", DAY, staff=False) is QuotaLimit.PUBLIC
    assert await reserve(mongo_db, small, "late@example.com", DAY, staff=True) is None


async def test_concurrent_public_emails_never_pass_the_public_share(
    settings: Settings, mongo_db: AsyncDatabase
):
    small = limited(settings, total=10, reserve=4)

    results = await asyncio.gather(
        *(reserve(mongo_db, small, f"u{i}@example.com", DAY, staff=False) for i in range(30))
    )

    assert results.count(None) == 6
    assert await reserve(mongo_db, small, "s@example.com", DAY, staff=True) is None


async def test_staff_booking_confirmations_use_the_staff_share(
    settings: Settings, mongo_db: AsyncDatabase
):
    mailer = FakeMailer()
    configured = limited(settings, total=2, reserve=1).model_copy(
        update={"email_from": "s@example.com"}
    )

    await send_booking_confirmation(mailer, _doc(source="online"), configured, mongo_db)
    await send_booking_confirmation(
        mailer, {**_doc(source="online"), "customer_email": "b@example.com"}, configured, mongo_db
    )
    assert len(mailer.sent) == 1  # the public share is one
    await send_booking_confirmation(mailer, _doc(source="barber"), configured, mongo_db)
    assert len(mailer.sent) == 2


async def test_alerts_fire_once_at_80_percent_and_at_the_limit(
    settings: Settings, mongo_db: AsyncDatabase, caplog: pytest.LogCaptureFixture
):
    small = limited(settings, total=10)

    with caplog.at_level(logging.WARNING):
        for i in range(12):
            await reserve(mongo_db, small, f"u{i}@example.com", DAY, staff=True)

    records = [(r.levelname, r.getMessage()) for r in caplog.records]
    assert [lvl for lvl, _ in records] == ["WARNING", "ERROR"]
    assert "80%" in records[0][1] and "limit reached" in records[1][1]
    assert "example.com" not in caplog.text


def test_staff_reserve_must_stay_below_the_daily_limit(settings: Settings):
    values = {**settings.model_dump(), "mongo_url": "mongodb://x"}
    Settings(**{**values, "email_daily_limit": 101, "email_staff_reserve": 100})
    with pytest.raises(ValueError):
        Settings(**{**values, "email_daily_limit": 100, "email_staff_reserve": 100})


@pytest.mark.parametrize("field", ["email_from", "email_username"])
@pytest.mark.parametrize("bad", ["a@x.com\r\nBcc: v@x.com", 'a"@x.com', "a\n@x.com"])
def test_sender_settings_reject_header_injection(settings: Settings, field: str, bad: str):
    with pytest.raises(ValueError):
        Settings(**{**settings.model_dump(), "mongo_url": "mongodb://x", field: bad})


# --- aliases ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("alias", "canonical"),
    [
        ("Ion+a@Example.com", "ion@example.com"),
        ("i.on@example.com", "i.on@example.com"),  # dots count outside Gmail
        ("I.o.N+x+y@gmail.com", "ion@gmail.com"),
        ("ion@googlemail.com", "ion@gmail.com"),
        (" i.on+1@GoogleMail.com ", "ion@gmail.com"),
    ],
)
def test_aliases_are_canonicalised(alias: str, canonical: str):
    assert email_quota.canonical_address(alias) == canonical


async def test_aliases_of_one_gmail_inbox_share_the_per_address_counter(
    settings: Settings, mongo_db: AsyncDatabase
):
    small = limited(settings, per_address=2)

    assert await reserve(mongo_db, small, "i.on@gmail.com", DAY, staff=True) is None
    assert await reserve(mongo_db, small, "ion+spam@googlemail.com", DAY, staff=True) is None
    assert await reserve(mongo_db, small, "ION@gmail.com", DAY, staff=True) is QuotaLimit.ADDRESS
