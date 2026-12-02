from pydantic import BaseModel


class ReviewOut(BaseModel):
    author: str
    author_url: str | None = None
    avatar_url: str | None = None
    rating: int
    text: str
    relative_time: str


class ReviewsOut(BaseModel):
    """Public Google reviews of the shop, as shown on the home page."""

    name: str | None = None
    rating: float | None = None
    total_ratings: int | None = None
    # The shop's Google Maps page ("see all reviews on Google").
    url: str | None = None
    reviews: list[ReviewOut]
