"""Shop hours and slot calculation. Pure functions: no database, no clock.

All wall-clock times are in the shop's timezone. Datetimes passed in and out are
timezone-aware, so daylight-saving changes are handled by zoneinfo.
"""

from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

SHOP_TZ = ZoneInfo("Europe/Bucharest")
SLOT_STEP = timedelta(minutes=15)
BOOKING_HORIZON_DAYS = 60  # how far ahead customers can book

# weekday() -> (open, close); missing day = closed. 0 is Monday.
OPENING_HOURS: dict[int, tuple[time, time]] = {
    **{d: (time(9), time(19)) for d in range(5)},
    5: (time(9), time(13)),
}
# After closing, services with an after-hours price can still be booked, but only in
# the earliest free gap, so the barber doesn't wait around between customers.
AFTER_HOURS: dict[int, tuple[time, time]] = {
    **{d: (time(19), time(21)) for d in range(5)},
    5: (time(13), time(15)),
}

Interval = tuple[datetime, datetime]


@dataclass(frozen=True)
class Slot:
    start: datetime  # aware, in SHOP_TZ
    available: bool
    after_hours: bool = False


def local(day: date, at: time) -> datetime:
    return datetime.combine(day, at, tzinfo=SHOP_TZ)


def day_bounds(day: date) -> Interval:
    """Local midnight to the next local midnight."""
    return local(day, time()), local(day + timedelta(days=1), time())


def shop_today(now: datetime) -> date:
    return now.astimezone(SHOP_TZ).date()


def is_bookable_day(day: date, now: datetime) -> bool:
    today = shop_today(now)
    return today <= day <= today + timedelta(days=BOOKING_HORIZON_DAYS)


def _overlaps(start: datetime, end: datetime, busy: list[Interval]) -> bool:
    return any(start < b_end and end > b_start for b_start, b_end in busy)


def compute_slots(
    day: date,
    duration: timedelta,
    busy: list[Interval],
    now: datetime,
    *,
    after_hours: bool,
) -> list[Slot]:
    """The regular slot grid for a day, plus at most one after-hours slot.

    busy holds the barber's appointments and breaks; slots overlapping them, or
    starting at or before now, are unavailable. Days outside the booking window and
    closed days have no slots.
    """
    if not is_bookable_day(day, now) or day.weekday() not in OPENING_HOURS:
        return []
    opens, closes = (local(day, t) for t in OPENING_HOURS[day.weekday()])

    slots = []
    start = opens
    while start + duration <= closes:
        free = start > now and not _overlaps(start, start + duration, busy)
        slots.append(Slot(start=start, available=free))
        start += SLOT_STEP

    if after_hours and (late := _after_hours_slot(day, duration, busy, now)):
        slots.append(late)
    return slots


def staff_move_slot(
    day: date,
    start: datetime,
    duration: timedelta,
    busy: list[Interval],
    now: datetime,
    *,
    after_hours: bool,
) -> Slot | None:
    """Whether staff may put an appointment of `duration` at `start` on `day`.

    Staff are less strict than customers: any start works (no 15-minute grid, no booking
    horizon), also inside the after-hours window when the service has an after-hours price
    (`after_hours`), not only in its earliest free gap. Breaks and appointments in `busy`
    still refuse, and so do closed days, times before opening, the past and anything that
    would end after the last allowed minute. The slot is marked after-hours when it ends
    after closing time.
    """
    local_start = start.astimezone(SHOP_TZ)
    if local_start.date() != day or day.weekday() not in OPENING_HOURS:
        return None
    if local_start <= now:
        return None
    opens, closes = (local(day, t) for t in OPENING_HOURS[day.weekday()])
    # Add the duration to the real instant, so a daylight-saving change cannot skew it.
    end = (start.astimezone(UTC) + duration).astimezone(SHOP_TZ)
    last = local(day, AFTER_HOURS[day.weekday()][1]) if after_hours else closes
    if local_start < opens or end > last or _overlaps(start, end, busy):
        return None
    return Slot(start=local_start, available=True, after_hours=end > closes)


def _after_hours_slot(
    day: date, duration: timedelta, busy: list[Interval], now: datetime
) -> Slot | None:
    window = AFTER_HOURS.get(day.weekday())
    if window is None:
        return None
    window_start, window_end = (local(day, t) for t in window)

    candidate = window_start
    for b_start, b_end in sorted(busy):
        if b_end <= candidate:
            continue
        if candidate + duration <= b_start:
            break
        candidate = b_end

    if candidate + duration > window_end or candidate <= now:
        return None
    return Slot(start=candidate, available=True, after_hours=True)
