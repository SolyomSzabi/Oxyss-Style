"""Staff login accounts (collection `barber_accounts`).

Every account belongs to exactly one barber, admins included. Passwords are hashed with
bcrypt (cost 12) in a worker thread so the event loop is not blocked.
"""

import asyncio
import functools
from typing import Any

import bcrypt
from bson import ObjectId
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.models.auth import MAX_PASSWORD_BYTES, AccountCreate, AuthAccount, check_password
from app.services import barbers
from app.services.clock import utcnow

BCRYPT_COST = 12


class AccountAlreadyExistsError(Exception):
    """The username is taken, or the barber already has an account."""


class AccountNotFoundError(Exception):
    pass


class UnknownBarberError(Exception):
    """An account can only be created for an existing barber."""


class InvalidPasswordError(ValueError):
    """The password is too short, or longer than bcrypt can use."""


@functools.cache
def _dummy_hash() -> bytes:
    """A hash with the real cost, checked when the username is unknown so that both
    cases take about the same time."""
    return bcrypt.hashpw(b"dummy-password-for-timing", bcrypt.gensalt(rounds=BCRYPT_COST))


def warm_up() -> None:
    """Compute the dummy hash now (called at startup) so no login pays for it."""
    _dummy_hash()


def _hash(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt(rounds=BCRYPT_COST)).decode()


def _verify(password: str, password_hash: bytes) -> bool:
    raw = password.encode()
    if len(raw) > MAX_PASSWORD_BYTES:
        # Never created, so can't be right. bcrypt 5 raises on such input; still do one
        # checkpw (against a fixed hash) to keep the timing the same.
        bcrypt.checkpw(raw[:MAX_PASSWORD_BYTES], _dummy_hash())
        return False
    return bcrypt.checkpw(raw, password_hash)


async def hash_password(password: str) -> str:
    try:
        check_password(password)
    except ValueError as exc:
        raise InvalidPasswordError(str(exc)) from exc
    return await asyncio.to_thread(_hash, password)


async def verify_password(password: str, password_hash: str) -> bool:
    return await asyncio.to_thread(_verify, password, password_hash.encode())


async def authenticate(db: AsyncDatabase, username: str, password: str) -> AuthAccount | None:
    """The account if the credentials are right and the account is active.

    Exactly one bcrypt check runs whether or not the username exists, and an inactive
    account is only rejected after it, so callers can't tell the cases apart by timing.
    """
    doc = await db.barber_accounts.find_one({"username": username})
    if doc is None:
        await asyncio.to_thread(_verify, password, _dummy_hash())
        return None
    ok = await verify_password(password, doc["password_hash"])
    if not ok or not doc["active"]:
        return None
    await db.barber_accounts.update_one({"_id": doc["_id"]}, {"$set": {"last_login_at": utcnow()}})
    return _to_account(doc)


def _to_account(doc: dict[str, Any]) -> AuthAccount:
    return AuthAccount(
        id=str(doc["_id"]),
        username=doc["username"],
        barber_id=doc["barber_id"],
        is_admin=doc["is_admin"],
        token_version=doc["token_version"],
    )


async def get_account_for_token(db: AsyncDatabase, sub: str, version: int) -> AuthAccount | None:
    """The account a token refers to, only if it is still valid right now: the account is
    active, the token version is current and its barber is active. Rights come from the
    database, never from token claims."""
    if not ObjectId.is_valid(sub):
        return None
    doc = await db.barber_accounts.find_one(
        {"_id": ObjectId(sub), "active": True, "token_version": version}
    )
    if doc is None or await barbers.get_barber(db, doc["barber_id"]) is None:
        return None
    return _to_account(doc)


async def create_account(db: AsyncDatabase, data: AccountCreate) -> dict[str, Any]:
    if await barbers.get_barber(db, data.barber_id, active_only=False) is None:
        raise UnknownBarberError(data.barber_id)
    now = utcnow()
    doc = {
        "username": data.username,
        "password_hash": await hash_password(data.password.get_secret_value()),
        "barber_id": data.barber_id,
        "is_admin": data.is_admin,
        "active": True,
        "token_version": 0,
        "created_at": now,
        "updated_at": now,
        "password_changed_at": now,
        "last_login_at": None,
    }
    try:
        result = await db.barber_accounts.insert_one(doc)
    except DuplicateKeyError as exc:
        what = "username" if "username" in str(exc) else "barber"
        raise AccountAlreadyExistsError(f"an account with this {what} already exists") from exc
    return {**doc, "_id": result.inserted_id}


async def reset_password(db: AsyncDatabase, username: str, password: str) -> None:
    """Set a new password and sign the account out everywhere (token_version + 1)."""
    now = utcnow()
    result = await db.barber_accounts.update_one(
        {"username": username},
        {
            "$set": {
                "password_hash": await hash_password(password),
                "password_changed_at": now,
                "updated_at": now,
            },
            "$inc": {"token_version": 1},
        },
    )
    if result.matched_count == 0:
        raise AccountNotFoundError(username)


async def set_active(db: AsyncDatabase, username: str, active: bool) -> None:
    """Deactivating also invalidates all issued tokens (token_version + 1)."""
    update: dict[str, Any] = {"$set": {"active": active, "updated_at": utcnow()}}
    if not active:
        update["$inc"] = {"token_version": 1}
    result = await db.barber_accounts.update_one({"username": username}, update)
    if result.matched_count == 0:
        raise AccountNotFoundError(username)


async def revoke_tokens(db: AsyncDatabase, account_id: str) -> None:
    """Sign the account out on every device (token_version + 1)."""
    await db.barber_accounts.update_one(
        {"_id": ObjectId(account_id)},
        {"$inc": {"token_version": 1}, "$set": {"updated_at": utcnow()}},
    )


async def list_accounts(db: AsyncDatabase) -> list[dict[str, Any]]:
    """Accounts without password hashes."""
    return await (
        db.barber_accounts.find({}, {"password_hash": 0}).sort("username").to_list(length=None)
    )
