from fastapi import APIRouter, HTTPException, Request

from app.models.appointments import Lang
from app.models.reviews import ReviewsOut
from app.ratelimit import limiter
from app.services.reviews import ReviewsSource, ReviewsUnavailableError

router = APIRouter(prefix="/reviews", tags=["reviews"])

# Answers come from the cache almost always (see services/reviews.py); the limit only
# stops scripted hammering.
REVIEWS_RATE_LIMIT = "30/minute"


@router.get("", response_model=ReviewsOut)
@limiter.limit(REVIEWS_RATE_LIMIT)
async def get_reviews(request: Request, lang: Lang = Lang.RO) -> ReviewsOut:
    source: ReviewsSource | None = request.app.state.reviews
    if source is None:  # not configured is a normal state, not a failure
        return ReviewsOut(reviews=[])
    try:
        # The database keeps the result across restarts; without one, memory only.
        return await source.get(lang, getattr(request.app.state, "db", None))
    except ReviewsUnavailableError:
        raise HTTPException(status_code=503, detail="Reviews are not available") from None
