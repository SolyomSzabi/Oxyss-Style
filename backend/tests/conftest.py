from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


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
