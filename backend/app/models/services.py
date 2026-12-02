from datetime import datetime
from enum import StrEnum
from typing import Annotated, Any, Self

from pydantic import BaseModel, Field, model_validator

from app.models.common import Money, Slug, SortOrder, StrictModel, from_minor


class ServiceCategory(StrEnum):
    MEN = "men"
    WOMEN = "women"
    CHILDREN = "children"


class LocalizedName(StrictModel):
    ro: Annotated[str, Field(min_length=1, max_length=80)]
    hu: Annotated[str, Field(min_length=1, max_length=80)]
    en: Annotated[str, Field(min_length=1, max_length=80)]


class LocalizedDescription(StrictModel):
    ro: Annotated[str, Field(min_length=1, max_length=500)]
    hu: Annotated[str, Field(min_length=1, max_length=500)]
    en: Annotated[str, Field(min_length=1, max_length=500)]


# Slots are planned on a 5-minute grid; no service is longer than a working day.
DurationMinutes = Annotated[int, Field(ge=5, le=480, multiple_of=5)]


class ServiceCreate(StrictModel):
    id: Slug
    name: LocalizedName
    description: LocalizedDescription | None = None
    category: ServiceCategory
    duration_minutes: DurationMinutes
    base_price: Money
    # Set only for services that may be booked after closing time, at this price.
    after_hours_price: Money | None = None
    sort_order: SortOrder = 0


class ServiceUpdate(StrictModel):
    name: LocalizedName | None = None
    description: LocalizedDescription | None = None
    category: ServiceCategory | None = None
    duration_minutes: DurationMinutes | None = None
    base_price: Money | None = None
    after_hours_price: Money | None = None
    sort_order: SortOrder | None = None
    active: bool | None = None

    @model_validator(mode="after")
    def check_fields(self) -> Self:
        if not self.model_fields_set:
            raise ValueError("at least one field must be provided")
        # Only the optional fields may be cleared with an explicit null.
        clearable = {"description", "after_hours_price"}
        for field in self.model_fields_set - clearable:
            if getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")
        return self


class OfferSet(StrictModel):
    """Assign a service to a barber, optionally with the barber's own price and duration."""

    barber_id: Slug
    service_id: Slug
    price: Money | None = None  # None: use the service's base price
    duration_minutes: DurationMinutes | None = None  # None: use the service's duration


class ServicePublic(BaseModel):
    id: str
    name: dict[str, str]
    description: dict[str, str] | None
    category: ServiceCategory
    duration_minutes: int
    price: float
    # Price when booked after closing time; None: the service cannot be booked then.
    after_hours_price: float | None = None

    @classmethod
    def from_doc(
        cls,
        doc: dict[str, Any],
        *,
        price_minor: int | None = None,
        duration_minutes: int | None = None,
    ) -> Self:
        """Build from a service document; the keyword args override base price/duration."""
        after_hours = doc.get("after_hours_price_minor")
        return cls(
            id=doc["_id"],
            name=doc["name"],
            description=doc.get("description"),
            category=doc["category"],
            duration_minutes=duration_minutes or doc["duration_minutes"],
            price=from_minor(doc["base_price_minor"] if price_minor is None else price_minor),
            after_hours_price=None if after_hours is None else from_minor(after_hours),
        )


class OfferInput(StrictModel):
    """Body of PUT /staff/barbers/{id}/offers/{service}; unset means the service default."""

    price: Money | None = None
    duration_minutes: DurationMinutes | None = None


class ServiceAdmin(BaseModel):
    """Admin view of a service, including inactive ones and timestamps."""

    id: str
    name: dict[str, str]
    description: dict[str, str] | None
    category: ServiceCategory
    duration_minutes: int
    base_price: float
    after_hours_price: float | None
    sort_order: int
    active: bool
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> Self:
        after_hours = doc.get("after_hours_price_minor")
        return cls(
            id=doc["_id"],
            name=doc["name"],
            description=doc.get("description"),
            category=doc["category"],
            duration_minutes=doc["duration_minutes"],
            base_price=from_minor(doc["base_price_minor"]),
            after_hours_price=None if after_hours is None else from_minor(after_hours),
            sort_order=doc["sort_order"],
            active=doc["active"],
            created_at=doc["created_at"],
            updated_at=doc["updated_at"],
        )
