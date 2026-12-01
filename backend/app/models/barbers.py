from datetime import datetime
from typing import Annotated, Any, Self

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, UrlConstraints, model_validator

SLUG_PATTERN = r"^[a-z0-9-]{2,32}$"

BarberSlug = Annotated[str, Field(pattern=SLUG_PATTERN)]
BarberName = Annotated[str, Field(min_length=1, max_length=60)]
SortOrder = Annotated[int, Field(ge=0, le=1000)]
HttpsUrl = Annotated[HttpUrl, UrlConstraints(allowed_schemes=["https"], max_length=500)]


class BarberCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    id: BarberSlug
    name: BarberName
    image_url: HttpsUrl | None = None
    sort_order: SortOrder = 0


class BarberUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: BarberName | None = None
    image_url: HttpsUrl | None = None
    sort_order: SortOrder | None = None
    active: bool | None = None

    @model_validator(mode="after")
    def check_fields(self) -> Self:
        if not self.model_fields_set:
            raise ValueError("at least one field must be provided")
        # Only image_url may be explicitly cleared with null.
        for field in ("name", "sort_order", "active"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")
        return self


class BarberPublic(BaseModel):
    id: str
    name: str
    image_url: str | None = None

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> Self:
        return cls(id=doc["_id"], name=doc["name"], image_url=doc.get("image_url"))


class BarberAdmin(BarberPublic):
    active: bool
    sort_order: int
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> Self:
        return cls(
            id=doc["_id"],
            name=doc["name"],
            image_url=doc.get("image_url"),
            active=doc["active"],
            sort_order=doc["sort_order"],
            created_at=doc["created_at"],
            updated_at=doc["updated_at"],
        )
