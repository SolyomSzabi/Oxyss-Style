import json
import logging

import pytest
from fastapi.testclient import TestClient
from pymongo.errors import ServerSelectionTimeoutError

from app.main import create_app
from app.observability import JsonFormatter


@pytest.fixture
def broken_client(settings):
    app = create_app(settings, connect_db=False)

    @app.get("/api/staff/boom/{item_id}")
    async def boom(item_id: str) -> None:
        raise RuntimeError("kaboom")

    with TestClient(app) as client:
        yield client


def test_unhandled_error_is_logged_with_the_id_the_client_gets(broken_client, caplog):
    with caplog.at_level(logging.ERROR, logger="app.requests"):
        response = broken_client.get(
            "/api/staff/boom/42?phone=0741000000", headers={"Origin": "http://localhost:5173"}
        )

    assert response.status_code == 500
    request_id = response.headers["x-request-id"]
    assert response.json() == {"detail": "Internal server error", "request_id": request_id}
    # The browser can read the answer, and it is still never cached.
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert response.headers["cache-control"] == "no-store"

    line = json.loads(JsonFormatter().format(caplog.records[-1]))
    assert line["request_id"] == request_id
    assert line["path"] == "/api/staff/boom/{item_id}"
    assert "kaboom" in line["exception"]
    assert "0741000000" not in json.dumps(line)


def test_every_answer_carries_a_request_id(client):
    first, second = client.get("/api/health"), client.get("/api/health")
    assert first.headers["x-request-id"] != second.headers["x-request-id"]


class _Db:
    def __init__(self, error: Exception | None = None) -> None:
        self.error = error

    async def command(self, name: str) -> dict[str, int]:
        if self.error:
            raise self.error
        return {"ok": 1}


def test_ready_needs_the_database(client):
    client.app.state.db = _Db()
    assert client.get("/api/health/ready").status_code == 200

    client.app.state.db = _Db(ServerSelectionTimeoutError("mongodb://secret-host"))
    response = client.get("/api/health/ready")
    assert response.status_code == 503
    assert response.json() == {"detail": "Database not reachable"}
