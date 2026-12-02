"""Google reviews: parsing, caching, failure handling, and the public endpoint."""

import logging
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.config import Settings
from app.main import create_app
from app.models.appointments import Lang
from app.services import reviews as reviews_module
from app.services.reviews import GoogleReviews, ReviewsUnavailableError, parse_place

API_KEY = "test-google-key-should-never-leak"


def place(**over: object) -> dict:
    base = {
        "name": "Oxy'ss Style",
        "rating": 4.8,
        "user_ratings_total": 120,
        "url": "https://maps.google.com/?cid=1",
        "reviews": [
            review("Ana", 4),
            review("Béla", 5),
            review("Cara", 5),
        ],
    }
    return base | over


def review(author: str, rating: int, **over: object) -> dict:
    base = {
        "author_name": author,
        "author_url": f"https://www.google.com/maps/contrib/{author}",
        "profile_photo_url": "https://lh3.googleusercontent.com/a/x",
        "rating": rating,
        "text": f"{author} says hi",
        "relative_time_description": "a month ago",
    }
    return base | over


class FakeGoogle:
    """An httpx transport that answers like the Place Details API and records requests."""

    def __init__(self) -> None:
        self.requests: list[httpx.Request] = []
        self.response: httpx.Response | Exception = self.ok(place())

    @staticmethod
    def ok(result: dict) -> httpx.Response:
        return httpx.Response(200, json={"status": "OK", "result": result})

    def handle(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if isinstance(self.response, Exception):
            raise self.response
        return self.response

    def transport(self) -> httpx.MockTransport:
        return httpx.MockTransport(self.handle)


@pytest.fixture
def google_settings(settings: Settings) -> Settings:
    return settings.model_copy(
        update={"google_api_key": SecretStr(API_KEY), "google_place_id": "place-1"}
    )


@pytest.fixture
def google() -> FakeGoogle:
    return FakeGoogle()


@pytest.fixture
def source(google_settings: Settings, google: FakeGoogle) -> GoogleReviews:
    return GoogleReviews(google_settings, transport=google.transport())


class Clock:
    def __init__(self, monkeypatch: pytest.MonkeyPatch) -> None:
        self.now = datetime(2026, 12, 2, 10, tzinfo=UTC)
        monkeypatch.setattr(reviews_module, "utcnow", lambda: self.now)

    def advance(self, delta: timedelta) -> None:
        self.now += delta


# --- parsing --------------------------------------------------------------------------


def test_parse_keeps_shown_fields_best_first():
    out = parse_place(place())

    assert (out.name, out.rating, out.total_ratings) == ("Oxy'ss Style", 4.8, 120)
    assert out.url == "https://maps.google.com/?cid=1"
    assert [r.author for r in out.reviews] == ["Béla", "Cara", "Ana"]  # stable within a rating
    assert out.reviews[0].model_dump() == {
        "author": "Béla",
        "author_url": "https://www.google.com/maps/contrib/Béla",
        "avatar_url": "https://lh3.googleusercontent.com/a/x",
        "rating": 5,
        "text": "Béla says hi",
        "relative_time": "a month ago",
    }


def test_parse_shows_at_most_six_reviews():
    out = parse_place(place(reviews=[review(f"R{i}", 5) for i in range(9)]))

    assert len(out.reviews) == 6


def test_parse_drops_malformed_reviews_and_unsafe_links():
    out = parse_place(
        place(
            reviews=[
                "not a dict",
                review("NoRating", 5) | {"rating": None},
                review("BadRating", 9),
                review("BoolRating", True),
                review("", 5),
                review("Evil", 5, author_url="javascript:alert(1)", profile_photo_url="data:x"),
                review("Long", 5, text="x" * 5000),
            ],
            url="http://insecure.example",
            rating="5",
            user_ratings_total=-3,
        )
    )

    assert [r.author for r in out.reviews] == ["Evil", "Long"]
    assert out.reviews[0].author_url is None and out.reviews[0].avatar_url is None
    assert len(out.reviews[1].text) == reviews_module.MAX_TEXT_LENGTH
    assert (out.url, out.rating, out.total_ratings) == (None, None, None)


def test_parse_handles_a_place_without_reviews():
    out = parse_place({})

    assert out.reviews == [] and out.name is None


# --- fetching and caching -----------------------------------------------------------


async def test_asks_google_for_the_requested_language(source, google):
    await source.get(Lang.HU)

    params = google.requests[0].url.params
    assert params["language"] == "hu" and params["place_id"] == "place-1"
    assert params["fields"] == reviews_module.FIELDS


async def test_results_are_cached_per_language(source, google, monkeypatch):
    clock = Clock(monkeypatch)

    await source.get(Lang.RO)
    await source.get(Lang.RO)
    await source.get(Lang.EN)
    assert len(google.requests) == 2

    clock.advance(reviews_module.CACHE_TTL + timedelta(seconds=1))
    await source.get(Lang.RO)
    assert len(google.requests) == 3


async def test_parallel_requests_share_one_google_call(source, google):
    import asyncio

    await asyncio.gather(*(source.get(Lang.RO) for _ in range(10)))

    assert len(google.requests) == 1


@pytest.mark.parametrize(
    "failure",
    [
        httpx.Response(500, text="boom"),
        httpx.Response(200, json={"status": "REQUEST_DENIED", "error_message": "bad key"}),
        httpx.Response(200, text="not json"),
        httpx.Response(200, json=["not", "a", "dict"]),
        httpx.ConnectTimeout("timed out"),
    ],
)
async def test_failure_without_cache_is_unavailable(source, google, failure):
    google.response = failure

    with pytest.raises(ReviewsUnavailableError):
        await source.get(Lang.RO)


async def test_failure_serves_the_last_good_result_for_a_while(source, google, monkeypatch):
    clock = Clock(monkeypatch)
    good = await source.get(Lang.RO)
    google.response = httpx.Response(503)

    clock.advance(reviews_module.CACHE_TTL + timedelta(minutes=1))
    assert await source.get(Lang.RO) == good

    clock.advance(reviews_module.STALE_LIMIT)
    with pytest.raises(ReviewsUnavailableError):
        await source.get(Lang.RO)


async def test_the_api_key_never_reaches_the_logs(source, google, caplog):
    caplog.set_level(logging.DEBUG)
    await source.get(Lang.EN)  # a successful request is not logged with its URL either
    for failure in (
        httpx.Response(403),
        httpx.ConnectError("connection refused"),
        httpx.Response(200, json={"status": "REQUEST_DENIED"}),
    ):
        google.response = failure
        with pytest.raises(ReviewsUnavailableError):
            await source.get(Lang.RO)

    assert caplog.records  # failures are logged...
    assert API_KEY not in caplog.text  # ...without the key


def test_needs_key_and_place_id(settings):
    with pytest.raises(ValueError):
        GoogleReviews(settings)


# --- endpoint -----------------------------------------------------------------------


def test_endpoint_returns_reviews(google_settings, source, google):
    app = create_app(google_settings, connect_db=False, reviews_source=source)
    with TestClient(app) as client:
        response = client.get("/api/reviews", params={"lang": "en"})

    assert response.status_code == 200
    body = response.json()
    assert body["rating"] == 4.8 and len(body["reviews"]) == 3
    assert google.requests[0].url.params["language"] == "en"
    assert API_KEY not in response.text


def test_endpoint_defaults_to_romanian(google_settings, source, google):
    app = create_app(google_settings, connect_db=False, reviews_source=source)
    with TestClient(app) as client:
        assert client.get("/api/reviews").status_code == 200

    assert google.requests[0].url.params["language"] == "ro"


def test_endpoint_rejects_unknown_language(google_settings, source):
    app = create_app(google_settings, connect_db=False, reviews_source=source)
    with TestClient(app) as client:
        assert client.get("/api/reviews", params={"lang": "de"}).status_code == 422


def test_endpoint_is_503_when_not_configured(client):
    response = client.get("/api/reviews")

    assert response.status_code == 503
    assert response.json() == {"detail": "Reviews are not available"}


def test_endpoint_is_503_without_details_when_google_fails(google_settings, source, google):
    google.response = httpx.Response(200, json={"status": "REQUEST_DENIED", "error_message": "x"})
    app = create_app(google_settings, connect_db=False, reviews_source=source)
    with TestClient(app) as client:
        response = client.get("/api/reviews")

    assert response.status_code == 503
    assert response.json() == {"detail": "Reviews are not available"}


def test_app_builds_the_google_source_only_when_configured(settings, google_settings):
    assert create_app(settings, connect_db=False).state.reviews is None
    assert isinstance(create_app(google_settings, connect_db=False).state.reviews, GoogleReviews)


def test_endpoint_is_rate_limited(google_settings, source):
    app = create_app(google_settings, connect_db=False, reviews_source=source)
    with TestClient(app) as client:
        codes = [client.get("/api/reviews").status_code for _ in range(31)]

    assert codes[:30] == [200] * 30 and codes[30] == 429
