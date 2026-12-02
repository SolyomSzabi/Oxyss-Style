import os
import uuid
from collections.abc import AsyncIterator, Iterator

import pytest
from fastapi.testclient import TestClient
from httpx import ASGITransport, AsyncClient
from pymongo import AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase

from app.config import Settings
from app.db import ensure_indexes, get_db
from app.main import create_app
from tests.staff_support import Staff


@pytest.fixture
def settings() -> Settings:
    return Settings(
        mongo_url="mongodb://localhost:27017",
        db_name="oxyss_test",
        jwt_secret="test-secret-that-is-at-least-32-characters-long",
        cors_origins=["http://localhost:5173"],
        _env_file=None,
    )


@pytest.fixture
def client(settings: Settings) -> Iterator[TestClient]:
    with TestClient(create_app(settings, connect_db=False)) as test_client:
        yield test_client


@pytest.fixture
async def mongo_db() -> AsyncIterator[AsyncDatabase]:
    """Throwaway real Mongo database with indexes; skipped when MONGO_TEST_URL is unset."""
    url = os.environ.get("MONGO_TEST_URL")
    if not url:
        pytest.skip("MONGO_TEST_URL not set")
    client = AsyncMongoClient(url, tz_aware=True, serverSelectionTimeoutMS=3000)
    db = client[f"oxyss_test_{uuid.uuid4().hex}"]
    try:
        await ensure_indexes(db)
        yield db
    finally:
        await client.drop_database(db.name)
        await client.close()


@pytest.fixture
async def api_client(settings: Settings, mongo_db: AsyncDatabase) -> AsyncIterator[AsyncClient]:
    app = create_app(settings, connect_db=False)
    app.dependency_overrides[get_db] = lambda: mongo_db
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac


@pytest.fixture(autouse=True)
def reset_rate_limiter() -> None:
    from app.ratelimit import limiter

    limiter.reset()


@pytest.fixture
async def staff(settings: Settings, mongo_db: AsyncDatabase) -> AsyncIterator[Staff]:
    from tests.staff_support import make_staff

    s = await make_staff(settings, mongo_db)
    async with s.client:
        yield s
