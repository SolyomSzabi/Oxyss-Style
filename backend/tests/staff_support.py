"""Helpers for tests of the staff API: accounts, tokens and a ready-made client."""

from dataclasses import dataclass, field
from datetime import UTC, datetime
from email.message import EmailMessage

import bcrypt
from httpx import ASGITransport, AsyncClient
from pymongo.asynchronous.database import AsyncDatabase

from app.config import Settings
from app.db import get_db
from app.main import create_app
from app.models.auth import AuthAccount
from app.models.barbers import BarberCreate
from app.security import create_access_token
from app.services import barbers as barber_service
from tests.test_availability import seed

PASSWORD = "correct horse"
# A cheap hash (cost 4) of PASSWORD: checkpw reads the cost from the hash, and tests that
# only need an account to exist would otherwise spend 250 ms per account.
FAST_HASH = bcrypt.hashpw(PASSWORD.encode(), bcrypt.gensalt(rounds=4)).decode()


def text_of(msg: EmailMessage) -> str:
    """The plain-text part of a booking email."""
    part = msg.get_body(("plain",))
    assert part is not None
    return part.get_content()


class FakeMailer:
    def __init__(self) -> None:
        self.sent: list[EmailMessage] = []

    async def send(self, msg: EmailMessage) -> None:
        self.sent.append(msg)


async def add_account(
    db: AsyncDatabase, username: str, barber_id: str, *, is_admin: bool = False
) -> AuthAccount:
    now = datetime.now(UTC)
    doc = {
        "username": username,
        "password_hash": FAST_HASH,
        "barber_id": barber_id,
        "is_admin": is_admin,
        "active": True,
        "token_version": 0,
        "created_at": now,
        "updated_at": now,
        "password_changed_at": now,
        "last_login_at": None,
    }
    result = await db.barber_accounts.insert_one(doc)
    return AuthAccount(str(result.inserted_id), username, barber_id, is_admin, 0)


@dataclass
class Staff:
    """A client plus accounts: amy and bob (barbers), root (admin, barber "boss")."""

    client: AsyncClient
    db: AsyncDatabase
    settings: Settings
    mailer: FakeMailer
    accounts: dict[str, AuthAccount] = field(default_factory=dict)

    def token(self, who: str, now: datetime | None = None) -> str:
        return create_access_token(self.accounts[who], self.settings, now or datetime.now(UTC))

    def h(self, who: str) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.token(who)}"}


async def make_staff(settings: Settings, db: AsyncDatabase, **settings_extra: object) -> Staff:
    """Caller must `async with staff.client`; seeds barbers, services and accounts."""
    settings = settings.model_copy(update={"email_from": "shop@example.com", **settings_extra})
    mailer = FakeMailer()
    app = create_app(settings, connect_db=False, mailer=mailer)
    app.dependency_overrides[get_db] = lambda: db
    client = AsyncClient(transport=ASGITransport(app=app), base_url="http://test")
    await seed(db)
    await barber_service.create_barber(db, BarberCreate(id="boss", name="Boss"))
    staff = Staff(client, db, settings, mailer)
    staff.accounts["amy"] = await add_account(db, "amy", "amy")
    staff.accounts["bob"] = await add_account(db, "bob", "bob")
    staff.accounts["root"] = await add_account(db, "root", "boss", is_admin=True)
    return staff
