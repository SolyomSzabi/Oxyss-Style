"""Every staff route needs a token; admin routes need an admin."""

import re

import jwt
import pytest

from app.main import create_app
from app.security import ALGORITHM
from tests.staff_support import Staff
from tests.test_auth import ME, bearer, claims, login, secret

_SAMPLES = {"barber_id": "amy", "service_id": "cut"}


def _staff_routes() -> list[tuple[str, str]]:
    # FastAPI nests included routers, so read the flattened routes from the OpenAPI schema.
    schema = create_app(connect_db=False, settings=_settings()).openapi()
    found = []
    for template, operations in schema["paths"].items():
        if template.startswith("/api/staff"):
            path = re.sub(r"\{(\w+)\}", lambda m: _SAMPLES.get(m[1], "0" * 24), template)
            found += [(method.upper(), path) for method in operations]
    return found


def _settings():
    from app.config import Settings

    return Settings(
        mongo_url="mongodb://localhost:27017",
        db_name="x",
        jwt_secret="test-secret-that-is-at-least-32-characters-long",
        cors_origins=["http://localhost:5173"],
        _env_file=None,
    )


ROUTES = _staff_routes()

ADMIN_ONLY = [
    ("GET", "/api/staff/barbers"),
    ("POST", "/api/staff/barbers"),
    ("GET", "/api/staff/barbers/amy"),
    ("PATCH", "/api/staff/barbers/amy"),
    ("GET", "/api/staff/services"),
    ("POST", "/api/staff/services"),
    ("GET", "/api/staff/services/cut"),
    ("PATCH", "/api/staff/services/cut"),
]


def test_the_route_sweep_finds_the_staff_routes():
    assert len(ROUTES) >= 20
    assert set(ADMIN_ONLY) <= set(ROUTES)


@pytest.mark.parametrize(("method", "path"), ROUTES)
async def test_no_token_is_401_on_every_staff_route(staff: Staff, method: str, path: str):
    response = await staff.client.request(method, path)

    assert response.status_code == 401, (method, path)
    assert response.json() == {"detail": "Not authenticated"}
    assert response.headers["www-authenticate"] == "Bearer"
    assert response.headers["cache-control"] == "no-store"


@pytest.mark.parametrize(("method", "path"), ROUTES)
async def test_garbage_token_is_401_on_every_staff_route(staff: Staff, method: str, path: str):
    headers = {"Authorization": "Bearer not.a.token"}
    assert (await staff.client.request(method, path, headers=headers)).status_code == 401


@pytest.mark.parametrize(("method", "path"), ADMIN_ONLY)
async def test_a_barber_gets_403_on_every_admin_route(staff: Staff, method: str, path: str):
    # with a valid body for writes, so a 403 can't be mistaken for a validation error
    body = {"id": "zed", "name": "Zed"} if "barbers" in path else {"active": False}
    response = await staff.client.request(method, path, json=body, headers=staff.h("amy"))

    assert response.status_code == 403
    assert response.json() == {"detail": "Admin only"}
    assert await staff.db.barbers.count_documents({"active": False}) == 0
    assert await staff.db.barbers.count_documents({"_id": "zed"}) == 0


async def test_an_admin_passes_the_admin_routes(staff: Staff):
    for method, path in ADMIN_ONLY:
        if method == "GET":
            assert (await staff.client.get(path, headers=staff.h("root"))).status_code == 200


def test_no_staff_route_deals_in_accounts():
    assert not [path for _, path in ROUTES if "account" in path or "password" in path]


async def test_cors_allows_the_authorization_header_and_put_but_no_credentials(staff: Staff):
    response = await staff.client.options(
        "/api/staff/barbers/amy/offers/cut",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "PUT",
            "Access-Control-Request-Headers": "authorization,content-type",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert "PUT" in response.headers["access-control-allow-methods"]
    assert "authorization" in response.headers["access-control-allow-headers"].lower()
    assert "access-control-allow-credentials" not in response.headers

    evil = await staff.client.options(
        "/api/staff/barbers",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "GET"},
    )
    assert "access-control-allow-origin" not in evil.headers


async def test_rights_come_from_the_database_not_the_token(staff: Staff):
    # a token claiming adm=true for a non-admin account
    forged = jwt.encode(claims(staff, adm=True), secret(staff), algorithm=ALGORITHM)
    response = await staff.client.get("/api/staff/services", headers=bearer(forged))
    assert response.status_code == 403
    me = await staff.client.get(ME, headers=bearer(forged))
    assert me.json()["is_admin"] is False


# --- no-store -----------------------------------------------------------------------


async def test_private_responses_are_never_cacheable(staff: Staff):
    forbidden = await staff.client.get("/api/staff/services", headers=staff.h("amy"))
    missing = await staff.client.delete(f"/api/staff/breaks/{'0' * 24}", headers=staff.h("amy"))
    created = await staff.client.post(
        "/api/staff/breaks",
        json={"barber_id": "amy", "date": "2026-12-07", "start_time": "12:00", "end_time": "13:00"},
        headers=staff.h("amy"),
    )
    no_content = await staff.client.delete(
        f"/api/staff/breaks/{created.json()['id']}", headers=staff.h("amy")
    )
    unauthorized = await staff.client.get("/api/staff/breaks")
    bad_login = await login(staff, "amy", "wrong")

    assert (forbidden.status_code, missing.status_code, no_content.status_code) == (403, 404, 204)
    for response in (forbidden, missing, created, no_content, unauthorized, bad_login):
        assert response.headers["cache-control"] == "no-store"
    # public responses are untouched
    assert "cache-control" not in (await staff.client.get("/api/barbers")).headers
