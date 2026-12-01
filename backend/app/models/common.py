from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field


class StrictModel(BaseModel):
    """Base for input models: unknown fields are rejected, strings are trimmed."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


# Hand-chosen, immutable ids for barbers and services (e.g. "oxy", "mens-haircut").
SLUG_PATTERN = r"^[a-z0-9-]{2,32}$"

Slug = Annotated[str, Field(pattern=SLUG_PATTERN)]
SortOrder = Annotated[int, Field(ge=0, le=1000)]

# Prices in RON as entered by an admin; stored as integer bani (see to_minor).
Money = Annotated[Decimal, Field(ge=0, le=10_000, decimal_places=2)]


def to_minor(amount: Decimal) -> int:
    """RON -> bani. Exact because Money allows at most two decimal places."""
    return int(amount.scaleb(2))


def from_minor(minor: int) -> float:
    """Bani -> RON for JSON output."""
    return minor / 100
