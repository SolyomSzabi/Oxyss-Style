"""Login, tokens and revocation against a real database."""

import asyncio
from datetime import UTC, datetime, timedelta

import bcrypt
import jwt
import pytest
from pydantic import ValidationError

from app.models.auth import AccountCreate, LoginRequest
from app.models.barbers import BarberCreate
from app.ratelimit import limiter
from app.security import ALGORITHM, ISSUER, create_access_token, decode_access_token
from app.services import accounts
from app.services import barbers as barber_service
from tests.staff_support import PASSWORD, Staff, add_account, make_staff

ME = "/api/auth/me"
LOGIN = "/api/auth/login"


def secret(staff: Staff) -> str:
    return staff.settings.jwt_secret.get_secret_value()


def claims(staff: Staff, **over: object) -> dict:
    now = datetime.now(UTC)
    base = {
        "sub": staff.accounts["amy"].id,
        "bid": "amy",
        "adm": False,
        "ver": 0,
        "iat": now,
        "exp": now + timedelta(hours=1),
        "iss": ISSUER,
    }
    return {k: v for k, v in {**base, **over}.items() if v is not None}


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


async def login(staff: Staff, username: str = "amy", password: str = PASSWORD, **headers: str):
    return await staff.client.post(
        LOGIN, json={"username": username, "password": password}, headers=headers
    )


# --- tokens -------------------------------------------------------------------------


async def test_token_round_trip(staff: Staff):
    token = staff.token("amy")
    decoded = decode_access_token(token, staff.settings)
    amy = staff.accounts["amy"]
    assert decoded["sub"] == amy.id and decoded["bid"] == "amy" and decoded["adm"] is False
    assert decoded["ver"] == 0 and decoded["iss"] == ISSUER
    assert decoded["exp"] - decoded["iat"] == 15 * 60 * 60  # default lifetime: 15 hours

    response = await staff.client.get(ME, headers=bearer(token))
    assert response.status_code == 200
    assert response.json() == {
        "username": "amy",
        "barber_id": "amy",
        "barber_name": "amy",
        "is_admin": False,
    }
    assert response.headers["cache-control"] == "no-store"


async def test_token_lifetime_follows_settings(staff: Staff):
    settings = staff.settings.model_copy(update={"jwt_expire_minutes": 5})
    now = datetime.now(UTC)
    decoded = decode_access_token(
        create_access_token(staff.accounts["amy"], settings, now), settings
    )
    assert decoded["exp"] - decoded["iat"] == 300


def _bad_tokens(staff: Staff) -> dict[str, str]:
    key = secret(staff)
    good = staff.token("amy")
    head, payload, sig = good.split(".")
    flipped = ("A" if sig[0] != "A" else "B") + sig[1:]
    long_ago = datetime.now(UTC) - timedelta(hours=1)
    return {
        "expired": jwt.encode(claims(staff, exp=long_ago), key, algorithm=ALGORITHM),
        "tampered": f"{head}.{payload}.{flipped}",
        "wrong_secret": jwt.encode(claims(staff), "x" * 40, algorithm=ALGORITHM),
        "alg_none": jwt.encode(claims(staff), None, algorithm="none"),
        "hs512": jwt.encode(claims(staff), key, algorithm="HS512"),
        "missing_ver": jwt.encode(claims(staff, ver=None), key, algorithm=ALGORITHM),
        "missing_sub": jwt.encode(claims(staff, sub=None), key, algorithm=ALGORITHM),
        "missing_iss": jwt.encode(claims(staff, iss=None), key, algorithm=ALGORITHM),
        "wrong_iss": jwt.encode(claims(staff, iss="someone-else"), key, algorithm=ALGORITHM),
        "sub_not_objectid": jwt.encode(claims(staff, sub="amy"), key, algorithm=ALGORITHM),
        "sub_is_number": jwt.encode(claims(staff, sub=5), key, algorithm=ALGORITHM),
        "ver_is_string": jwt.encode(claims(staff, ver="0"), key, algorithm=ALGORITHM),
        "wrong_version": jwt.encode(claims(staff, ver=7), key, algorithm=ALGORITHM),
        "unknown_account": jwt.encode(claims(staff, sub="0" * 24), key, algorithm=ALGORITHM),
    }


async def test_bad_tokens_are_rejected_with_401(staff: Staff):
    assert (await staff.client.get(ME, headers=bearer(staff.token("amy")))).status_code == 200
    for name, token in _bad_tokens(staff).items():
        response = await staff.client.get(ME, headers=bearer(token))
        assert response.status_code == 401, name
        assert response.json() == {"detail": "Not authenticated"}, name
        assert response.headers["www-authenticate"] == "Bearer", name


async def test_decode_rejects_what_the_api_rejects(staff: Staff):
    for name, token in _bad_tokens(staff).items():
        if name in ("wrong_version", "unknown_account", "sub_not_objectid"):
            continue  # valid tokens; the database says no
        with pytest.raises(jwt.InvalidTokenError):
            decode_access_token(token, staff.settings)


@pytest.mark.parametrize("header", [None, "", "Bearer", "Bearer ", "Basic abc", "Bearer a.b.c"])
async def test_missing_or_malformed_authorization_is_401(staff: Staff, header: str | None):
    headers = {} if header is None else {"Authorization": header}
    response = await staff.client.get(ME, headers=headers)
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


# --- login --------------------------------------------------------------------------


async def test_login_success(staff: Staff):
    response = await login(staff)

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer" and body["expires_in"] == 15 * 60 * 60
    assert body["account"] == {
        "username": "amy",
        "barber_id": "amy",
        "barber_name": "amy",
        "is_admin": False,
    }
    assert "password" not in response.text and "hash" not in response.text
    assert response.headers["cache-control"] == "no-store"
    assert (await staff.client.get(ME, headers=bearer(body["access_token"]))).status_code == 200
    doc = await staff.db.barber_accounts.find_one({"username": "amy"})
    assert doc["last_login_at"] is not None


async def test_login_username_is_case_insensitive(staff: Staff):
    assert (await login(staff, "  AmY ")).status_code == 200


async def test_failures_are_indistinguishable(staff: Staff):
    await staff.db.barber_accounts.update_one({"username": "bob"}, {"$set": {"active": False}})

    wrong = await login(staff, "amy", "wrong password")
    unknown = await login(staff, "nobody", PASSWORD)
    inactive = await login(staff, "bob", PASSWORD)
    weird = await login(staff, "../etc/passwd; {$ne: 1}", PASSWORD)

    for response in (wrong, unknown, inactive, weird):
        assert response.status_code == 401
        assert response.json() == {"detail": "Invalid username or password"}
        assert response.headers["www-authenticate"] == "Bearer"
    assert (
        wrong.json() == unknown.json() == inactive.json() == weird.json()
    )  # same body byte for byte


async def test_unknown_user_still_runs_one_bcrypt_check(staff: Staff, monkeypatch):
    calls = []
    real = bcrypt.checkpw

    def counting(password: bytes, hashed: bytes) -> bool:
        calls.append(hashed)
        return real(password, hashed)

    monkeypatch.setattr(bcrypt, "checkpw", counting)

    assert (await login(staff, "nobody", "whatever")).status_code == 401
    assert len(calls) == 1
    calls.clear()
    assert (await login(staff, "amy", "wrong")).status_code == 401
    assert len(calls) == 1
    calls.clear()
    assert (await login(staff, "amy", PASSWORD)).status_code == 200
    assert len(calls) == 1


async def test_password_over_72_bytes_is_401_not_500(staff: Staff, monkeypatch):
    calls = []
    real = bcrypt.checkpw
    monkeypatch.setattr(bcrypt, "checkpw", lambda p, h: calls.append(1) or real(p, h))
    too_long = PASSWORD + "x" * 70  # 83 bytes; its first 72 are not the password anyway

    for username in ("amy", "nobody"):
        response = await login(staff, username, too_long)
        assert response.status_code == 401
        assert response.json() == {"detail": "Invalid username or password"}
    assert len(calls) == 2  # still one check per attempt


async def test_long_password_prefix_cannot_log_in(staff: Staff):
    # bcrypt ignores everything after 72 bytes; we must not, or "<password>junk" would match.
    await staff.db.barber_accounts.update_one(
        {"username": "amy"},
        {"$set": {"password_hash": bcrypt.hashpw(b"p" * 72, bcrypt.gensalt(4)).decode()}},
    )
    assert (await login(staff, "amy", "p" * 72)).status_code == 200
    assert (await login(staff, "amy", "p" * 72 + "junk")).status_code == 401


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"username": "amy"},
        {"password": "x"},
        {"username": "", "password": "x"},
        {"username": "amy", "password": ""},
        {"username": "a" * 65, "password": "x"},
        {"username": "amy", "password": "x" * 129},
        {"username": "amy", "password": "x", "extra": 1},
        {"username": {"$ne": ""}, "password": "x"},
        {"username": 5, "password": "x"},
    ],
)
async def test_malformed_login_body_is_422(staff: Staff, body: dict):
    response = await staff.client.post(LOGIN, json=body)
    assert response.status_code == 422


def test_login_request_lowercases_and_keeps_password_as_typed():
    request = LoginRequest(username=" Amy ", password=" Pa ss ")
    assert request.username == "amy" and request.password == " Pa ss "


async def test_login_is_limited_per_ip(staff: Staff):
    for _ in range(5):
        assert (await login(staff, "amy", "wrong")).status_code == 401

    response = await login(staff, "amy", PASSWORD)  # even a correct one: the 6th in a minute
    assert response.status_code == 429


async def test_login_is_limited_per_ip_even_when_successful(staff: Staff):
    for _ in range(5):
        assert (await login(staff, "amy")).status_code == 200
    assert (await login(staff, "amy")).status_code == 429


async def failures(db, username: str, ip: str | list[str], n: int = 1, ago: int = 0) -> None:
    at = datetime.now(UTC) - timedelta(minutes=ago)
    ips = ip if isinstance(ip, list) else [ip] * n
    await db.login_failures.insert_many(
        [{"username": username, "ip": each, "at": at} for each in ips]
    )


async def test_user_is_locked_only_for_the_ip_with_10_failures(settings, mongo_db):
    staff = await make_staff(settings, mongo_db, behind_fly_proxy=True)
    async with staff.client:
        await failures(mongo_db, "amy", "203.0.113.1", 10)

        locked = await login(staff, "amy", PASSWORD, **{"Fly-Client-IP": "203.0.113.1"})
        assert locked.status_code == 429
        assert locked.headers["retry-after"] == "900"
        assert locked.headers["cache-control"] == "no-store"
        # the same user from another address is not locked out by the attacker
        other = await login(staff, "amy", PASSWORD, **{"Fly-Client-IP": "198.51.100.7"})
        assert other.status_code == 200
        # and other usernames from the locked address are fine too
        assert (
            await login(staff, "bob", PASSWORD, **{"Fly-Client-IP": "203.0.113.1"})
        ).status_code == 200


async def test_real_failures_lock_the_pair_on_the_eleventh_attempt(settings, mongo_db, monkeypatch):
    monkeypatch.setattr(limiter, "enabled", False)  # only the failure limit is under test
    staff = await make_staff(settings, mongo_db)
    async with staff.client:
        for _ in range(10):
            assert (await login(staff, "amy", "wrong")).status_code == 401
        assert (await login(staff, "amy", PASSWORD)).status_code == 429
        # refused attempts leave no reservation behind, so the lock does not grow
        assert await mongo_db.login_failures.count_documents({"username": "amy"}) == 10


async def test_username_backstop_across_many_ips(settings, mongo_db):
    staff = await make_staff(settings, mongo_db, behind_fly_proxy=True)
    async with staff.client:
        await failures(mongo_db, "amy", [f"203.0.{i // 250}.{i % 250 + 1}" for i in range(99)])
        ok = await login(staff, "amy", PASSWORD, **{"Fly-Client-IP": "198.51.100.1"})
        assert ok.status_code == 200  # 99 failures + this attempt = 100: still allowed

        await failures(mongo_db, "amy", [f"192.0.{i // 250}.{i % 250 + 1}" for i in range(100)])
        response = await login(staff, "amy", PASSWORD, **{"Fly-Client-IP": "198.51.100.2"})
        assert response.status_code == 429
        # other usernames are unaffected
        other = await login(staff, "bob", PASSWORD, **{"Fly-Client-IP": "198.51.100.2"})
        assert other.status_code == 200


async def test_parallel_logins_cannot_exceed_the_limit(settings, mongo_db, monkeypatch):
    monkeypatch.setattr(limiter, "enabled", False)
    staff = await make_staff(settings, mongo_db)
    calls = []
    real = bcrypt.checkpw
    monkeypatch.setattr(bcrypt, "checkpw", lambda p, h: calls.append(1) or real(p, h))
    async with staff.client:
        responses = await asyncio.gather(*(login(staff, "amy", "wrong") for _ in range(30)))

    codes = [r.status_code for r in responses]
    assert len(calls) <= 10
    assert codes.count(401) == len(calls) and codes.count(429) == 30 - len(calls)
    assert codes.count(429) >= 20


async def test_successes_do_not_count_toward_the_limits(settings, mongo_db):
    staff = await make_staff(settings, mongo_db, behind_fly_proxy=True)
    async with staff.client:
        for i in range(12):
            response = await login(staff, "amy", PASSWORD, **{"Fly-Client-IP": f"203.0.113.{i}"})
            assert response.status_code == 200
        assert await mongo_db.login_failures.count_documents({}) == 0


async def test_old_failures_do_not_lock(staff: Staff):
    await failures(staff.db, "amy", "127.0.0.1", 20, ago=16)
    assert (await login(staff, "amy")).status_code == 200


async def test_failure_documents_expire_by_ttl_index(staff: Staff):
    indexes = await staff.db.login_failures.index_information()
    assert indexes["login_failures_ttl"]["expireAfterSeconds"] == 15 * 60


async def test_login_fails_while_the_barber_is_inactive(staff: Staff):
    await barber_service.deactivate_barber(staff.db, "amy")
    assert (await login(staff)).status_code == 401


# --- revocation ---------------------------------------------------------------------


async def test_token_stops_working_after_deactivate_and_stays_dead_after_activate(staff: Staff):
    token = staff.token("amy")
    assert (await staff.client.get(ME, headers=bearer(token))).status_code == 200

    await accounts.set_active(staff.db, "amy", False)
    assert (await staff.client.get(ME, headers=bearer(token))).status_code == 401
    assert (await login(staff)).status_code == 401

    await accounts.set_active(staff.db, "amy", True)
    assert (await staff.client.get(ME, headers=bearer(token))).status_code == 401  # version moved
    assert (await login(staff)).status_code == 200


async def test_token_stops_working_after_password_reset(staff: Staff):
    token = staff.token("amy")

    await accounts.reset_password(staff.db, "amy", "a brand new one")

    assert (await staff.client.get(ME, headers=bearer(token))).status_code == 401
    assert (await login(staff)).status_code == 401
    assert (await login(staff, "amy", "a brand new one")).status_code == 200
    doc = await staff.db.barber_accounts.find_one({"username": "amy"})
    assert doc["token_version"] == 1 and doc["password_changed_at"] is not None


async def test_token_stops_working_when_the_barber_is_deactivated(staff: Staff):
    token = staff.token("amy")
    await barber_service.deactivate_barber(staff.db, "amy")
    assert (await staff.client.get(ME, headers=bearer(token))).status_code == 401


# --- accounts service ---------------------------------------------------------------


async def test_create_account_rules(staff: Staff):
    await barber_service.create_barber(staff.db, BarberCreate(id="zed", name="Zed"))

    def data(**over):
        return AccountCreate(
            **{"username": "zed", "barber_id": "zed", "password": PASSWORD, **over}
        )

    doc = await accounts.create_account(staff.db, data(username="Zed"))
    assert doc["username"] == "zed" and doc["password_hash"].startswith("$2b$12$")
    assert doc["token_version"] == 0 and doc["active"] is True

    with pytest.raises(accounts.AccountAlreadyExistsError):
        await accounts.create_account(staff.db, data())  # same username
    with pytest.raises(accounts.AccountAlreadyExistsError):
        await accounts.create_account(staff.db, data(username="zed2"))  # barber has one already
    with pytest.raises(accounts.UnknownBarberError):
        await accounts.create_account(staff.db, data(username="ghost", barber_id="ghost"))
    for listed in await accounts.list_accounts(staff.db):
        assert "password_hash" not in listed


@pytest.mark.parametrize(
    "bad",
    [
        {"username": "ab"},
        {"username": "a" * 33},
        {"username": "has space"},
        {"username": "UPPER!"},
        {"barber_id": "X"},
        {"password": ""},
        {"password": "x" * 11},
        {"password": "x" * 73},
        {"password": "é" * 37},  # 74 bytes
        {"is_admin": "maybe"},
        {"extra": 1},
    ],
)
def test_account_create_validation(bad: dict):
    with pytest.raises(ValidationError):
        AccountCreate(**{"username": "zed", "barber_id": "zed", "password": PASSWORD, **bad})


def test_length_is_the_only_password_rule():
    for pw in ("x" * 12, "é" * 12, "x" * 72, "é" * 36):
        AccountCreate(username="zed", barber_id="zed", password=pw)


async def test_password_is_not_in_repr(staff: Staff):
    data = AccountCreate(username="zed", barber_id="zed", password="hunter2hunter2")
    assert "hunter2" not in repr(data) and "hunter2" not in str(data.model_dump())


async def test_one_account_per_barber_is_enforced_by_an_index(staff: Staff):
    with pytest.raises(Exception, match="uniq_account_barber"):
        await add_account(staff.db, "amy-second", "amy")


# --- logout -------------------------------------------------------------------------


async def test_logout_signs_out_every_device(staff: Staff):
    first = (await login(staff)).json()["access_token"]
    second = staff.token("amy")  # another device, token issued earlier
    bob = staff.token("bob")

    response = await staff.client.post("/api/auth/logout", headers=bearer(first))

    assert response.status_code == 204 and response.content == b""
    assert response.headers["cache-control"] == "no-store"
    assert (await staff.client.get(ME, headers=bearer(first))).status_code == 401
    assert (await staff.client.get(ME, headers=bearer(second))).status_code == 401
    assert (await staff.client.get(ME, headers=bearer(bob))).status_code == 200  # others stay
    assert (await login(staff)).status_code == 200  # logging in again works
    assert (await staff.client.post("/api/auth/logout")).status_code == 401
