"""The real app over a throwaway local database, for the browser tests (frontend/e2e).

    E2E_PASSWORD=... python -m tests.e2e_server

Playwright starts it by itself. The database is dropped first, so it only ever touches the
fixed name below on this machine.
"""

import asyncio
import os

import uvicorn
from pydantic import SecretStr
from pymongo import AsyncMongoClient

from app.config import Settings
from app.db import ensure_indexes
from app.main import create_app
from app.models.auth import AccountCreate
from app.models.barbers import BarberCreate
from app.models.services import OfferSet, ServiceCreate
from app.services import accounts, barbers, catalog

MONGO_URL = "mongodb://localhost:27017"
DB_NAME = "oxyss_e2e"
PORT = 8765

# One barber per test, so tests running side by side cannot take each other's times.
BARBERS = {"amy": "Amy", "bob": "Bob", "cleo": "Cleo"}


async def seed(password: str) -> None:
    client = AsyncMongoClient(MONGO_URL, tz_aware=True, serverSelectionTimeoutMS=5000)
    try:
        await client.drop_database(DB_NAME)
        db = client[DB_NAME]
        await ensure_indexes(db)
        name = {"ro": "Tuns", "hu": "Hajvágás", "en": "Haircut"}
        await catalog.create_service(
            db,
            ServiceCreate(id="cut", name=name, category="men", duration_minutes=30, base_price=60),
        )
        for barber_id, barber_name in BARBERS.items():
            await barbers.create_barber(db, BarberCreate(id=barber_id, name=barber_name))
            await catalog.set_offer(db, OfferSet(barber_id=barber_id, service_id="cut"))
        await accounts.create_account(
            db,
            AccountCreate(
                username="amy", barber_id="amy", is_admin=True, password=SecretStr(password)
            ),
        )
    finally:
        await client.close()


def main() -> None:
    password = os.environ["E2E_PASSWORD"]
    asyncio.run(seed(password))
    settings = Settings(
        mongo_url=MONGO_URL,
        db_name=DB_NAME,
        jwt_secret=os.urandom(32).hex(),
        cors_origins=["http://localhost:4174"],
        _env_file=None,
    )
    uvicorn.run(create_app(settings), host="127.0.0.1", port=PORT, log_level="warning")


if __name__ == "__main__":
    main()
