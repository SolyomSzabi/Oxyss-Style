"""Google reviews of the shop, read from Place Details in the Places API (New).

The legacy Places API can no longer be switched on for new Google Cloud projects, so this
uses the new endpoint. The API key travels in a header, never in the URL. httpx errors are
still never logged or returned (only the exception type and HTTP status), and httpx's own
INFO log line is raised to WARNING.

Cost: asking for `reviews` bills the request at the Place Details Enterprise + Atmosphere
rate, with only 1,000 free requests a month. So a result is kept for CACHE_TTL per
language, in memory and in MongoDB (collection `reviews_cache`), which survives the machine
stopping when idle and is shared by every machine: at most 4 requests a day per language.
If Google fails, the last good result is served while it is younger than STALE_LIMIT.
"""

import asyncio
import logging
import re
from datetime import datetime, timedelta
from typing import Any, Protocol
from urllib.parse import quote

import httpx
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import PyMongoError

from app.config import Settings
from app.models.appointments import Lang
from app.models.reviews import ReviewOut, ReviewsOut
from app.services.clock import utcnow

logger = logging.getLogger(__name__)
logging.getLogger("httpx").setLevel(logging.WARNING)

PLACE_DETAILS_URL = "https://places.googleapis.com/v1/places/{place_id}"
FIELD_MASK = "displayName,rating,userRatingCount,googleMapsUri,reviews"
TIMEOUT_SECONDS = 10
CACHE_TTL = timedelta(hours=6)
STALE_LIMIT = timedelta(days=3)
MAX_REVIEWS = 6
MAX_TEXT_LENGTH = 2000
MAX_SHORT_TEXT = 200
_API_KEY_SHAPE = re.compile(r"AIza[0-9A-Za-z_-]{10,}")


class ReviewsUnavailableError(Exception):
    """Google could not be reached or answered with an error, and nothing usable is cached."""


class ReviewsSource(Protocol):
    async def get(self, lang: Lang, db: AsyncDatabase | None = None) -> ReviewsOut: ...


class GoogleReviews:
    def __init__(self, settings: Settings, transport: httpx.AsyncBaseTransport | None = None):
        if settings.google_api_key is None or not settings.google_place_id:
            raise ValueError("GOOGLE_API_KEY and GOOGLE_PLACE_ID are required")
        self._key = settings.google_api_key.get_secret_value()
        self._place_id = settings.google_place_id
        self._transport = transport
        self._cache: dict[Lang, tuple[datetime, ReviewsOut]] = {}
        self._locks = {lang: asyncio.Lock() for lang in Lang}

    async def get(self, lang: Lang, db: AsyncDatabase | None = None) -> ReviewsOut:
        """The reviews in `lang`. With `db` the result is also kept in (and read from) MongoDB."""
        cached = self._cache.get(lang)
        if cached and utcnow() - cached[0] < CACHE_TTL:
            return cached[1]
        async with self._locks[lang]:  # one Google request per language at a time
            now = utcnow()
            cached = self._newest(self._cache.get(lang), await _load(db, lang))
            if cached:
                self._cache[lang] = cached
                if now - cached[0] < CACHE_TTL:
                    return cached[1]
            try:
                result = parse_place(await self._fetch(lang))
            except ReviewsUnavailableError:
                if cached and now - cached[0] < STALE_LIMIT:
                    return cached[1]
                raise
            self._cache[lang] = (now, result)
            await _store(db, lang, now, result)
            return result

    @staticmethod
    def _newest(
        *entries: tuple[datetime, ReviewsOut] | None,
    ) -> tuple[datetime, ReviewsOut] | None:
        present = [entry for entry in entries if entry]
        return max(present, key=lambda entry: entry[0]) if present else None

    async def _fetch(self, lang: Lang) -> dict[str, Any]:
        url = PLACE_DETAILS_URL.format(place_id=quote(self._place_id, safe=""))
        headers = {"X-Goog-Api-Key": self._key, "X-Goog-FieldMask": FIELD_MASK}
        try:
            async with httpx.AsyncClient(
                transport=self._transport, timeout=TIMEOUT_SECONDS
            ) as client:
                response = await client.get(
                    url, params={"languageCode": lang.value}, headers=headers
                )
            response.raise_for_status()
            data = response.json()
        except httpx.HTTPStatusError as exc:
            logger.warning(
                "Google reviews: HTTP %s (%s)", exc.response.status_code, _reason(exc.response)
            )
            raise ReviewsUnavailableError from None
        except (httpx.HTTPError, ValueError) as exc:
            logger.warning("Google reviews: %s", type(exc).__name__)
            raise ReviewsUnavailableError from None
        if not isinstance(data, dict):
            logger.warning("Google reviews: unexpected answer")
            raise ReviewsUnavailableError
        return data


def _reason(response: httpx.Response) -> str:
    """Why Google refused, to tell a disabled API from a restricted key: its reason code
    (such as SERVICE_DISABLED) and the start of its message, with anything shaped like an
    API key removed. Google's messages name the project and the rule, not the key."""
    try:
        error = response.json()["error"]
        reasons = [d["reason"] for d in error.get("details", []) if "reason" in d]
        code = str(reasons[0] if reasons else error.get("status", ""))
        message = str(error.get("message", ""))
    except (ValueError, KeyError, TypeError, AttributeError):
        return "unknown"
    code = code[:60] if code.replace("_", "").isalnum() else "unknown"
    message = _API_KEY_SHAPE.sub("[key]", message)
    message = "".join(ch for ch in message if ch.isprintable())[:200]
    return f"{code}: {message}" if message else code


async def _load(db: AsyncDatabase | None, lang: Lang) -> tuple[datetime, ReviewsOut] | None:
    """The result kept in MongoDB, if any. A database problem only means no cache."""
    if db is None:
        return None
    try:
        doc = await db.reviews_cache.find_one({"_id": lang.value})
        return (doc["at"], ReviewsOut.model_validate(doc["data"])) if doc else None
    except (PyMongoError, KeyError, ValueError) as exc:
        logger.warning("reviews cache not readable (%s)", type(exc).__name__)
        return None


async def _store(db: AsyncDatabase | None, lang: Lang, at: datetime, result: ReviewsOut) -> None:
    if db is None:
        return
    try:
        await db.reviews_cache.replace_one(
            {"_id": lang.value}, {"at": at, "data": result.model_dump()}, upsert=True
        )
    except PyMongoError as exc:
        logger.warning("reviews cache not writable (%s)", type(exc).__name__)


def parse_place(place: dict[str, Any]) -> ReviewsOut:
    """Only the fields the page shows, type-checked: Google's data is not trusted blindly."""
    raw = place.get("reviews")
    reviews = [r for r in (_review(item) for item in raw) if r] if isinstance(raw, list) else []
    reviews.sort(key=lambda r: r.rating, reverse=True)  # stable: Google's order within a rating
    rating = place.get("rating")
    total = place.get("userRatingCount")
    return ReviewsOut(
        name=_text(_localized(place.get("displayName")), MAX_SHORT_TEXT),
        rating=float(rating) if _is_number(rating) and 0 <= rating <= 5 else None,
        total_ratings=total if type(total) is int and total >= 0 else None,
        url=_https_url(place.get("googleMapsUri")),
        reviews=reviews[:MAX_REVIEWS],
    )


def _review(item: object) -> ReviewOut | None:
    if not isinstance(item, dict):
        return None
    rating = item.get("rating")
    author_info = item.get("authorAttribution")
    author_info = author_info if isinstance(author_info, dict) else {}
    author = _text(author_info.get("displayName"), MAX_SHORT_TEXT)
    if not (_is_number(rating) and rating in (1, 2, 3, 4, 5)) or not author:
        return None
    text = _localized(item.get("text")) or _localized(item.get("originalText"))
    return ReviewOut(
        author=author,
        author_url=_https_url(author_info.get("uri")),
        avatar_url=_https_url(author_info.get("photoUri")),
        rating=int(rating),
        text=_text(text, MAX_TEXT_LENGTH) or "",
        relative_time=_text(item.get("relativePublishTimeDescription"), MAX_SHORT_TEXT) or "",
    )


def _localized(value: object) -> object:
    """The text of a LocalizedText object ({"text": ..., "languageCode": ...})."""
    return value.get("text") if isinstance(value, dict) else None


def _text(value: object, limit: int) -> str | None:
    return value.strip()[:limit] if isinstance(value, str) and value.strip() else None


def _is_number(value: object) -> bool:
    return isinstance(value, int | float) and not isinstance(value, bool)


def _https_url(value: object) -> str | None:
    """Only https links reach the page (no javascript: or data: URLs from upstream data)."""
    if not isinstance(value, str) or len(value) > 2048:
        return None
    return value if value.startswith("https://") else None
