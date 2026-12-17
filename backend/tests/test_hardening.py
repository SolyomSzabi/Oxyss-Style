"""The body limit and the security headers, on any route."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.hardening import MAX_BODY_BYTES, SECURITY_HEADERS

LOGIN = "/api/auth/login"


@pytest.fixture(autouse=True)
def no_database(client: TestClient) -> None:
    client.app.state.db = None  # the routes here refuse the request before they use it


def chunks(size: int) -> Iterator[bytes]:
    for _ in range(size // 1024):
        yield b"x" * 1024


def test_a_large_body_is_413(client: TestClient):
    response = client.post(LOGIN, content=b"x" * (MAX_BODY_BYTES + 1))
    assert response.status_code == 413


def test_a_large_body_without_a_length_is_413_and_not_read_to_the_end(client: TestClient):
    response = client.post(LOGIN, content=chunks(100 * MAX_BODY_BYTES))
    assert response.status_code == 413


@pytest.mark.parametrize("chunked", [False, True])
def test_a_body_up_to_the_limit_reaches_the_route(client: TestClient, chunked: bool):
    content = chunks(MAX_BODY_BYTES) if chunked else b"x" * MAX_BODY_BYTES
    # 422: the route read it, and it is not JSON.
    assert client.post(LOGIN, content=content).status_code == 422


def test_a_chunked_body_arrives_whole(client: TestClient):
    parts = iter([b'{"username": "a', b'my", "nonsense": 1}'])
    response = client.post(LOGIN, content=parts, headers={"Content-Type": "application/json"})
    assert {tuple(error["loc"]) for error in response.json()["detail"]} == {
        ("body", "password"),
        ("body", "nonsense"),
    }


def test_the_browser_may_read_a_413(client: TestClient):
    origin = "http://localhost:5173"
    response = client.post(LOGIN, content=b"x" * (MAX_BODY_BYTES + 1), headers={"Origin": origin})
    assert response.headers["access-control-allow-origin"] == origin


@pytest.mark.parametrize("path", ["/api/health", "/api/nothing-here", "/api/staff/customers"])
def test_every_answer_has_the_security_headers(client: TestClient, path: str):
    response = client.get(path)
    assert {name: response.headers.get(name) for name in SECURITY_HEADERS} == SECURITY_HEADERS
