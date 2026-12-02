"""Google reviews of the shop, read from the Places API (Place Details, legacy endpoint).

The API key travels in the query string, so httpx errors (whose messages contain the URL)
are never logged or returned; only the exception type and HTTP status are logged. httpx's
own INFO log line ("HTTP Request: GET <url>") would print the key too, so its logger is
raised to WARNING here.

Results are kept in memory for CACHE_TTL per language. This keeps a busy home page, or
someone reloading it in a loop, from turning into one billed Google request per visit.
If Google fails, the last good result is served while it is younger than STALE_LIMIT.
"""

import asyncio
import logging
from datetime import datetime, timedelta
from typing import Any, Protocol

import httpx

from app.config import Settings
from app.models.appointments import Lang
from app.models.reviews import ReviewOut, ReviewsOut
from app.services.clock import utcnow

logger = logging.getLogger(__name__)
logging.getLogger("httpx").setLevel(logging.WARNING)

PLACE_DETAILS_URL = "https://maps.googleapis.com/maps/api/place/details/json"
FIELDS = "name,rating,user_ratings_total,url,reviews"
TIMEOUT_SECONDS = 10
CACHE_TTL = timedelta(minutes=10)
STALE_LIMIT = timedelta(hours=6)
MAX_REVIEWS = 6
MAX_TEXT_LENGTH = 2000
MAX_SHORT_TEXT = 200


class ReviewsUnavailableError(Exception):
    """Google could not be reached or answered with an error, and nothing usable is cached."""


class ReviewsSource(Protocol):
    async def get(self, lang: Lang) -> ReviewsOut: ...


class GoogleReviews:
    def __init__(self, settings: Settings, transport: httpx.AsyncBaseTransport | None = None):
        if settings.google_api_key is None or not settings.google_place_id:
            raise ValueError("GOOGLE_API_KEY and GOOGLE_PLACE_ID are required")
        self._key = settings.google_api_key.get_secret_value()
        self._place_id = settings.google_place_id
        self._transport = transport
        self._cache: dict[Lang, tuple[datetime, ReviewsOut]] = {}
        self._locks = {lang: asyncio.Lock() for lang in Lang}

    async def get(self, lang: Lang) -> ReviewsOut:
        cached = self._cache.get(lang)
        if cached and utcnow() - cached[0] < CACHE_TTL:
            return cached[1]
        async with self._locks[lang]:  # one Google request per language at a time
            cached = self._cache.get(lang)
            now = utcnow()
            if cached and now - cached[0] < CACHE_TTL:
                return cached[1]
            try:
                result = parse_place(await self._fetch(lang))
            except ReviewsUnavailableError:
                if cached and now - cached[0] < STALE_LIMIT:
                    return cached[1]
                raise
            self._cache[lang] = (now, result)
            return result

    async def _fetch(self, lang: Lang) -> dict[str, Any]:
        params = {
            "place_id": self._place_id,
            "fields": FIELDS,
            "language": lang.value,
            "key": self._key,
        }
        try:
            async with httpx.AsyncClient(
                transport=self._transport, timeout=TIMEOUT_SECONDS
            ) as client:
                response = await client.get(PLACE_DETAILS_URL, params=params)
            response.raise_for_status()
            data = response.json()
        except httpx.HTTPStatusError as exc:
            logger.warning("Google reviews: HTTP %s", exc.response.status_code)
            raise ReviewsUnavailableError from None
        except (httpx.HTTPError, ValueError) as exc:
            logger.warning("Google reviews: %s", type(exc).__name__)
            raise ReviewsUnavailableError from None
        if not isinstance(data, dict) or data.get("status") != "OK":
            status = data.get("status") if isinstance(data, dict) else None
            logger.warning("Google reviews: API status %s", str(status)[:40])
            raise ReviewsUnavailableError
        result = data.get("result")
        return result if isinstance(result, dict) else {}


def parse_place(place: dict[str, Any]) -> ReviewsOut:
    """Only the fields the page shows, type-checked: Google's data is not trusted blindly."""
    raw = place.get("reviews")
    reviews = [r for r in (_review(item) for item in raw) if r] if isinstance(raw, list) else []
    reviews.sort(key=lambda r: r.rating, reverse=True)  # stable: Google's order within a rating
    rating = place.get("rating")
    total = place.get("user_ratings_total")
    return ReviewsOut(
        name=_text(place.get("name"), MAX_SHORT_TEXT),
        rating=float(rating) if _is_number(rating) and 0 <= rating <= 5 else None,
        total_ratings=total if type(total) is int and total >= 0 else None,
        url=_https_url(place.get("url")),
        reviews=reviews[:MAX_REVIEWS],
    )


def _review(item: object) -> ReviewOut | None:
    if not isinstance(item, dict):
        return None
    rating = item.get("rating")
    author = _text(item.get("author_name"), MAX_SHORT_TEXT)
    if not (type(rating) is int and 1 <= rating <= 5) or not author:
        return None
    return ReviewOut(
        author=author,
        author_url=_https_url(item.get("author_url")),
        avatar_url=_https_url(item.get("profile_photo_url")),
        rating=rating,
        text=_text(item.get("text"), MAX_TEXT_LENGTH) or "",
        relative_time=_text(item.get("relative_time_description"), MAX_SHORT_TEXT) or "",
    )


def _text(value: object, limit: int) -> str | None:
    return value.strip()[:limit] if isinstance(value, str) and value.strip() else None


def _is_number(value: object) -> bool:
    return isinstance(value, int | float) and not isinstance(value, bool)


def _https_url(value: object) -> str | None:
    """Only https links reach the page (no javascript: or data: URLs from upstream data)."""
    if not isinstance(value, str) or len(value) > 2048:
        return None
    return value if value.startswith("https://") else None
