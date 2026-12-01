from datetime import UTC, date, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from pymongo.asynchronous.database import AsyncDatabase

from app.db import get_db
from app.models.availability import AvailableDates, DaySlots, SlotPublic
from app.models.common import SLUG_PATTERN, from_minor
from app.services import availability
from app.services.schedule import SHOP_TZ

router = APIRouter(prefix="/barbers/{barber_id}", tags=["availability"])

Db = Annotated[AsyncDatabase, Depends(get_db)]
BarberId = Annotated[str, Path(pattern=SLUG_PATTERN)]
ServiceId = Annotated[str, Query(pattern=SLUG_PATTERN)]
Month = Annotated[str, Query(pattern=r"^\d{4}-(0[1-9]|1[0-2])$", description="YYYY-MM")]


@router.get("/slots", response_model=DaySlots)
async def get_slots(
    barber_id: BarberId,
    service_id: ServiceId,
    day: Annotated[date, Query(alias="date")],
    db: Db,
) -> DaySlots:
    """The slot grid of one day; empty when the shop is closed or the day can't be booked."""
    try:
        offer, slots = await availability.get_day_slots(
            db, barber_id, service_id, day, datetime.now(UTC)
        )
    except availability.OfferNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Service not offered by this barber") from exc
    return DaySlots(
        date=day,
        duration_minutes=offer.duration_minutes,
        slots=[
            SlotPublic(
                time=slot.start.astimezone(SHOP_TZ).strftime("%H:%M"),
                available=slot.available,
                after_hours=slot.after_hours,
                price=from_minor(availability.slot_price_minor(offer, slot)),
            )
            for slot in slots
        ],
    )


@router.get("/available-dates", response_model=AvailableDates)
async def get_available_dates(
    barber_id: BarberId, service_id: ServiceId, month: Month, db: Db
) -> AvailableDates:
    """Days of a month with at least one free slot, for the booking calendar."""
    year, month_number = (int(part) for part in month.split("-"))
    try:
        dates = await availability.get_available_dates(
            db, barber_id, service_id, year, month_number, datetime.now(UTC)
        )
    except availability.OfferNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Service not offered by this barber") from exc
    return AvailableDates(month=month, dates=dates)
