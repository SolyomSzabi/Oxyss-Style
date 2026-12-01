from typing import Annotated

from pydantic import Field

# Hand-chosen, immutable ids for barbers and services (e.g. "oxy", "mens-haircut").
SLUG_PATTERN = r"^[a-z0-9-]{2,32}$"

Slug = Annotated[str, Field(pattern=SLUG_PATTERN)]
SortOrder = Annotated[int, Field(ge=0, le=1000)]
