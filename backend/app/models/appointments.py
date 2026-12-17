import re
import unicodedata
from datetime import UTC, date, datetime, timedelta
from enum import StrEnum
from typing import Annotated, Any, Self

from pydantic import (
    BaseModel,
    EmailStr,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

from app.models.common import Slug, StrictModel, from_minor
from app.services.schedule import SHOP_TZ

MIN_DURATION = 15
DURATION_STEP = 5

_PHONE_NOISE = re.compile(r"[ \-.()]")
_PHONE = re.compile(r"^\+?[0-9]{9,15}$")
# Cc: control, Cf: format (bidi overrides, zero-width), Zl/Zp: line/paragraph separators.
_HIDDEN_CATEGORIES = {"Cc", "Cf", "Zl", "Zp"}
# Bookings are for the near future; this also keeps date arithmetic far from overflow.
MAX_BOOKING_DATE_DISTANCE = timedelta(days=366)


class Status(StrEnum):
    # The first four must match availability.BUSY_STATUSES.
    PENDING = "pending"
    CONFIRMED = "confirmed"
    COMPLETED = "completed"
    NO_SHOW = "no_show"  # the customer did not come
    CANCELLED = "cancelled"


class Lang(StrEnum):
    RO = "ro"
    HU = "hu"
    EN = "en"


class Source(StrEnum):
    ONLINE = "online"
    BARBER = "barber"


def _no_control_chars(value: str, *, allow_newlines: bool = False) -> str:
    """Reject control, invisible and direction-changing characters (e.g. U+202E, U+2028)."""
    text = value.replace("\n", "") if allow_newlines else value
    if any(unicodedata.category(ch) in _HIDDEN_CATEGORIES for ch in text):
        raise ValueError("control or invisible characters are not allowed")
    return value


def normalize_phone(value: str) -> str:
    """'0741 123 456' and '0040741123456' both become '+40741123456'."""
    _no_control_chars(value)
    phone = _PHONE_NOISE.sub("", value)
    if phone.startswith("00"):
        phone = "+" + phone[2:]
    elif re.fullmatch(r"07[0-9]{8}", phone):
        phone = "+40" + phone[1:]
    if not _PHONE.fullmatch(phone):
        raise ValueError("invalid phone number")
    return phone


def check_near_date(value: date) -> date:
    # The booking horizon is checked later (409); this only rejects absurd dates.
    today = datetime.now(SHOP_TZ).date()
    if abs(value - today) > MAX_BOOKING_DATE_DISTANCE:
        raise ValueError("date is too far from today")
    return value


# Services one booking may hold: e.g. a haircut, colouring, styling and a beard trim.
MAX_SERVICES_PER_BOOKING = 4


class _BookingFields(StrictModel):
    barber_id: Slug
    # Booked together, done one after the other by the same barber, in this order.
    service_ids: Annotated[list[Slug], Field(min_length=1, max_length=MAX_SERVICES_PER_BOOKING)]
    date: date
    time: Annotated[str, StringConstraints(pattern=r"^([01][0-9]|2[0-3]):[0-5][0-9]$")]
    customer_name: Annotated[str, StringConstraints(min_length=2, max_length=80)]
    customer_phone: Annotated[str, StringConstraints(max_length=40)]
    note: Annotated[str, StringConstraints(max_length=300)] | None = None
    lang: Lang = Lang.RO

    @field_validator("date")
    @classmethod
    def _near_date(cls, value: date) -> date:
        return check_near_date(value)

    @model_validator(mode="before")
    @classmethod
    def _legacy_service_id(cls, data: Any) -> Any:
        # Clients from before bundles send one service_id. Frontend and backend deploy
        # separately, so accept it for a while: {"service_id": x} -> {"service_ids": [x]}.
        if isinstance(data, dict) and "service_id" in data and "service_ids" not in data:
            data = {**data, "service_ids": [data["service_id"]]}
            del data["service_id"]
        return data

    @field_validator("service_ids")
    @classmethod
    def _distinct(cls, value: list[str]) -> list[str]:
        if len(set(value)) != len(value):
            raise ValueError("a service can only be booked once")
        return value

    @field_validator("customer_name")
    @classmethod
    def _name(cls, value: str) -> str:
        return _no_control_chars(value)

    @field_validator("note")
    @classmethod
    def _note(cls, value: str | None) -> str | None:
        return value and _no_control_chars(value, allow_newlines=True)

    @field_validator("customer_phone")
    @classmethod
    def _phone(cls, value: str) -> str:
        return normalize_phone(value)


Email = Annotated[EmailStr, StringConstraints(max_length=254)]


class AppointmentCreate(_BookingFields):
    """Public online booking. Price, names and duration are always computed server side."""

    customer_email: Email

    @field_validator("customer_email")
    @classmethod
    def _lower(cls, value: str) -> str:
        return value.lower()


class BarberBookingCreate(_BookingFields):
    """Manual booking by a barber: email is optional and the duration may be shortened."""

    customer_email: Email | None = None
    duration_minutes: int | None = Field(default=None, ge=MIN_DURATION, multiple_of=DURATION_STEP)

    @field_validator("customer_email")
    @classmethod
    def _lower(cls, value: str | None) -> str | None:
        return value.lower() if value else None


class AppointmentUpdate(StrictModel):
    status: Status | None = None
    duration_minutes: int | None = Field(default=None, ge=MIN_DURATION, multiple_of=DURATION_STEP)


class Position(StrictModel):
    """A place in the calendar: one barber's column at a local date and time."""

    barber_id: Slug
    date: date
    # Staff plan on a 5-minute grid.
    time: Annotated[str, StringConstraints(pattern=r"^([01][0-9]|2[0-3]):[0-5][05]$")]

    @field_validator("date")
    @classmethod
    def _near_date(cls, value: date) -> date:
        return check_near_date(value)


class AppointmentMove(StrictModel):
    """Move an appointment. `expected` is where the client believes it is now, so a move
    made from a stale screen is refused instead of silently overwriting a colleague's."""

    target: Position
    expected: Position

    @model_validator(mode="after")
    def _must_move(self) -> Self:
        if self.target == self.expected:
            raise ValueError("target is the same as the current position")
        return self


def service_ids_of(doc: dict[str, Any]) -> list[str]:
    """The booked services; appointments made before bundles only have service_id."""
    return list(doc.get("service_ids") or [doc["service_id"]])


def _local(value: datetime) -> datetime:
    value = value.replace(tzinfo=UTC) if value.tzinfo is None else value
    return value.astimezone(SHOP_TZ)


class AppointmentPublic(BaseModel):
    """What the booking customer gets back. Never contains contact details."""

    id: str
    barber_id: str
    barber_name: str
    service_id: str  # the first of service_ids
    service_ids: list[str]
    service_name: dict[str, str]  # all names joined, e.g. "Haircut + Beard trim"
    date: date
    time: str
    end_time: str
    duration_minutes: int
    price: float
    after_hours: bool
    status: Status

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> Self:
        start, end = _local(doc["start"]), _local(doc["end"])
        return cls(
            id=str(doc["_id"]),
            barber_id=doc["barber_id"],
            barber_name=doc["barber_name"],
            service_id=doc["service_id"],
            service_ids=service_ids_of(doc),
            service_name=doc["service_name"],
            date=start.date(),
            time=start.strftime("%H:%M"),
            end_time=end.strftime("%H:%M"),
            duration_minutes=doc["duration_minutes"],
            price=from_minor(doc["price_minor"]),
            after_hours=doc["after_hours"],
            status=doc["status"],
        )


class AppointmentBarber(AppointmentPublic):
    """Authenticated barber view: adds the customer's contact details."""

    # Empty/null once the appointment has been anonymized.
    customer_name: str
    customer_phone: str | None
    customer_email: str | None
    note: str | None
    source: Source
    created_at: datetime
    moved_at: datetime | None = None  # set when staff moved the appointment
    no_shows: int = Field(description="Missed appointments of this customer, this one included")
    blocked: bool = Field(description="This customer may not book online")

    @classmethod
    def from_doc(cls, doc: dict[str, Any], *, no_shows: int = 0, blocked: bool = False) -> Self:
        public = AppointmentPublic.from_doc(doc).model_dump()
        return cls(
            **public,
            customer_name=doc["customer_name"],
            customer_phone=doc["customer_phone"],
            customer_email=doc.get("customer_email"),
            note=doc.get("note"),
            source=doc["source"],
            created_at=doc["created_at"],
            moved_at=doc.get("moved_at"),
            no_shows=no_shows,
            blocked=blocked,
        )


class CustomerSuggestion(BaseModel):
    """A past customer, to fill in a manual booking (staff only: holds contact details)."""

    name: str
    phone: str
    email: str | None
    lang: Lang
