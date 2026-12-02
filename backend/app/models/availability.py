from datetime import date, datetime, time, timedelta
from typing import Annotated, Any, Self

from pydantic import BaseModel, Field, model_validator

from app.models.common import Slug, StrictModel
from app.models.services import ServiceCategory
from app.services.schedule import SHOP_TZ

MAX_BLOCK_DAYS = 366


def _local(value: datetime) -> datetime:
    return value.astimezone(SHOP_TZ)


class BreakCreate(StrictModel):
    """A barber is unavailable for part of one day (lunch, errand, ...)."""

    barber_id: Slug
    date: date
    start_time: time
    end_time: time
    title: Annotated[str, Field(min_length=1, max_length=80)] = "Break"

    @model_validator(mode="after")
    def check_times(self) -> Self:
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be after start_time")
        return self


class BlockCreate(StrictModel):
    """Services that can't be booked between two dates (inclusive).

    Every field that is set narrows the block; unset means "all":
    - nothing set: the whole shop is closed (holiday);
    - barber_id only: that barber is away (vacation);
    - category or service_id: those services are unavailable, for one barber or all.
    """

    start_date: date
    end_date: date
    barber_id: Slug | None = None
    service_id: Slug | None = None
    category: ServiceCategory | None = None
    reason: Annotated[str, Field(max_length=200)] | None = None  # internal note

    @model_validator(mode="after")
    def check_range(self) -> Self:
        if self.end_date < self.start_date:
            raise ValueError("end_date must not be before start_date")
        if self.end_date - self.start_date >= timedelta(days=MAX_BLOCK_DAYS):
            raise ValueError(f"a block can span at most {MAX_BLOCK_DAYS} days")
        if self.service_id and self.category:
            raise ValueError("give service_id or category, not both")
        return self


class SlotPublic(BaseModel):
    time: str  # "HH:MM", shop local time
    available: bool
    after_hours: bool
    price: float


class DaySlots(BaseModel):
    date: date
    duration_minutes: int
    slots: list[SlotPublic]


class AvailableDates(BaseModel):
    month: str
    dates: list[date]


class BreakOut(BaseModel):
    id: str
    barber_id: str
    date: date
    start_time: str  # "HH:MM", shop local time
    end_time: str
    title: str

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> Self:
        start, end = _local(doc["start"]), _local(doc["end"])
        return cls(
            id=str(doc["_id"]),
            barber_id=doc["barber_id"],
            date=start.date(),
            start_time=start.strftime("%H:%M"),
            end_time=end.strftime("%H:%M"),
            title=doc["title"],
        )


class BlockOut(BaseModel):
    id: str
    start_date: date
    end_date: date
    barber_id: str | None
    service_id: str | None
    category: ServiceCategory | None
    reason: str | None

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> Self:
        return cls(
            id=str(doc["_id"]),
            start_date=date.fromisoformat(doc["start_date"]),
            end_date=date.fromisoformat(doc["end_date"]),
            barber_id=doc.get("barber_id"),
            service_id=doc.get("service_id"),
            category=doc.get("category"),
            reason=doc.get("reason"),
        )
