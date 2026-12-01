"""Slot calculation, without a database. 2026-12-07 is a Monday."""

from datetime import UTC, date, time, timedelta

from app.services.schedule import BOOKING_HORIZON_DAYS, compute_slots, day_bounds, local

MONDAY = date(2026, 12, 7)
SATURDAY = date(2026, 12, 12)
SUNDAY = date(2026, 12, 13)
NOW = local(date(2026, 12, 1), time(8))  # well before every test day
HALF_HOUR = timedelta(minutes=30)


def times(slots, *, available=None):
    return [
        s.start.strftime("%H:%M") for s in slots if available is None or s.available is available
    ]


def slots_for(day=MONDAY, duration=HALF_HOUR, busy=(), now=NOW, after_hours=False):
    return compute_slots(day, duration, list(busy), now, after_hours=after_hours)


def test_weekday_grid_fits_duration_before_closing():
    slots = slots_for()

    assert times(slots)[:3] == ["09:00", "09:15", "09:30"]
    assert times(slots)[-1] == "18:30"
    assert len(slots) == 39
    assert all(s.available and not s.after_hours for s in slots)


def test_saturday_short_day_and_sunday_closed():
    assert times(slots_for(SATURDAY))[-1] == "12:30"
    assert slots_for(SUNDAY) == []


def test_busy_interval_blocks_overlapping_slots_only():
    lunch = (local(MONDAY, time(12)), local(MONDAY, time(13)))

    unavailable = times(slots_for(busy=[lunch]), available=False)

    # 11:45 would end at 12:15; 13:00 starts exactly when lunch ends.
    assert unavailable == ["11:45", "12:00", "12:15", "12:30", "12:45"]


def test_past_slots_today_are_unavailable():
    now = local(MONDAY, time(10, 5))

    slots = slots_for(now=now)

    assert times(slots, available=False)[-1] == "10:00"
    assert times(slots, available=True)[0] == "10:15"


def test_days_outside_booking_window_have_no_slots():
    today = NOW.date()

    assert slots_for(day=today - timedelta(days=1)) == []
    assert slots_for(day=today + timedelta(days=BOOKING_HORIZON_DAYS + 1)) == []
    last_day = today + timedelta(days=BOOKING_HORIZON_DAYS)  # a Saturday: open
    assert slots_for(day=last_day) != []


def after_hours_times(**kwargs):
    return [
        s.start.strftime("%H:%M") for s in slots_for(after_hours=True, **kwargs) if s.after_hours
    ]


def test_after_hours_offers_only_earliest_gap():
    assert after_hours_times() == ["19:00"]
    assert after_hours_times(day=SATURDAY) == ["13:00"]
    assert after_hours_times(day=SUNDAY) == []
    assert slots_for(after_hours=False)[-1].after_hours is False


def test_after_hours_skips_past_busy_time():
    late = (local(MONDAY, time(19)), local(MONDAY, time(19, 30)))
    overrun = (local(MONDAY, time(18, 30)), local(MONDAY, time(19, 10)))
    gap_too_small = [late, (local(MONDAY, time(19, 45)), local(MONDAY, time(21)))]

    assert after_hours_times(busy=[late]) == ["19:30"]
    assert after_hours_times(busy=[overrun]) == ["19:10"]
    assert after_hours_times(busy=gap_too_small) == []


def test_after_hours_slot_must_fit_window_and_be_in_future():
    assert after_hours_times(duration=timedelta(minutes=125)) == []
    assert after_hours_times(now=local(MONDAY, time(19, 0))) == []


def test_day_bounds_follow_daylight_saving():
    start, end = day_bounds(date(2027, 3, 28))  # clocks go forward in Romania

    # Same-zone subtraction is wall-clock time in Python, so compare the real instants.
    assert end.astimezone(UTC) - start.astimezone(UTC) == timedelta(hours=23)
