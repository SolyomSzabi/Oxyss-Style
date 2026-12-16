"""Phone numbers and email addresses that may not book online."""

from datetime import datetime
from enum import StrEnum
from typing import Annotated, Any, Self

from pydantic import (
    BaseModel,
    Field,
    StringConstraints,
    TypeAdapter,
    field_validator,
    model_validator,
)

from app.models.appointments import Email, _no_control_chars, normalize_phone
from app.models.common import StrictModel

_EMAIL = TypeAdapter(Email)


class ContactKind(StrEnum):
    PHONE = "phone"
    EMAIL = "email"


def normalize_contact(kind: ContactKind, value: str) -> str:
    """The form bookings store: '+40741123456' or a lowercase address."""
    if kind == ContactKind.PHONE:
        return normalize_phone(value)
    return _EMAIL.validate_python(value).lower()


class BlockedContactCreate(StrictModel):
    kind: ContactKind
    value: Annotated[str, StringConstraints(min_length=3, max_length=254)]
    # Why, for the colleagues; staff only.
    note: Annotated[str, StringConstraints(max_length=200)] | None = None

    @field_validator("note")
    @classmethod
    def _note(cls, value: str | None) -> str | None:
        return value and _no_control_chars(value)

    @model_validator(mode="after")
    def _normalized(self) -> Self:
        self.value = normalize_contact(self.kind, self.value)
        return self


class BlockedContact(BaseModel):
    id: str
    kind: ContactKind
    value: str
    note: str | None = None
    created_at: datetime
    created_by: str = Field(description="Username of the admin who added it")

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> Self:
        return cls(
            id=str(doc["_id"]),
            kind=doc["kind"],
            value=doc["value"],
            note=doc.get("note"),
            created_at=doc["created_at"],
            created_by=doc["created_by"],
        )
