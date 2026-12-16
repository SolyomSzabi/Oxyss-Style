"""The booking email itself: dates per language, HTML escaping and the calendar file."""

from datetime import UTC, date, datetime, timedelta

import pytest

from app.services.email_templates import Booking, long_date, render_html, render_ics, render_text

START = datetime(2026, 12, 18, 10, 0, tzinfo=UTC)


def booking(**over: object) -> Booking:
    values: dict = {
        "lang": "en",
        "start": START,
        "service": "Haircut",
        "several_services": False,
        "barber": "Oxy",
        "duration_minutes": 30,
        "price": "60",
        "after_hours": False,
        "phone": "+40 741 161 016",
        "changed": False,
        **over,
    }
    return Booking(**values)


@pytest.mark.parametrize(
    ("lang", "expected"),
    [
        ("hu", "2026. december 18., péntek"),
        ("ro", "vineri, 18 decembrie 2026"),
        ("en", "Friday, 18 December 2026"),
    ],
)
def test_long_dates(lang: str, expected: str):
    assert long_date(date(2026, 12, 18), lang) == expected


@pytest.mark.parametrize("lang", ["ro", "hu", "en"])
@pytest.mark.parametrize("changed", [False, True])
def test_every_language_renders_both_kinds(lang: str, changed: bool):
    b = booking(lang=lang, changed=changed, after_hours=True)
    text, html = render_text(b), render_html(b)
    for part in (text, html):
        assert "10:00" in part and "60 RON" in part and "Oxy" in part
        assert "{n}" not in part and "{barber}" not in part  # every placeholder filled


def test_after_hours_and_phone_are_optional():
    plain = render_text(booking(phone=None))
    assert "+40" not in plain and "tel:" not in render_html(booking(phone=None))
    assert "Outside opening hours" not in plain
    assert "Outside opening hours" in render_text(booking(after_hours=True))


def test_shop_values_are_escaped_in_html():
    html = render_html(booking(service="Cut <b>&</b>", barber='O"xy'))
    assert "Cut &lt;b&gt;&amp;&lt;/b&gt;" in html and "O&quot;xy" in html
    assert "<b>&</b>" not in html


def test_calendar_event_is_valid_and_folded():
    now = datetime(2026, 12, 16, 12, 0, tzinfo=UTC)
    ics = render_ics(
        booking(lang="hu", service="Hajvágás, festés; szárítás" * 3),
        uid="abc",
        end_utc=START + timedelta(minutes=30),
        now_utc=now,
    )
    lines = ics.split("\r\n")
    assert ics.endswith("\r\n") and lines[0] == "BEGIN:VCALENDAR"
    assert "UID:abc@oxyss" in lines and "DTSTART:20261218T100000Z" in lines
    assert "DTEND:20261218T103000Z" in lines and "DTSTAMP:20261216T120000Z" in lines
    assert all(len(line.encode()) <= 75 for line in lines)
    unfolded = ics.replace("\r\n ", "")
    assert "SUMMARY:Oxyss: Hajvágás\\, festés\\; szárítás" in unfolded
