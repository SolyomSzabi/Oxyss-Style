"""python -m app.cli legacy import: one-off import from the old site's database."""

import argparse
from datetime import UTC, datetime

from pymongo import AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase

from app.cli.common import CliError
from app.config import Settings
from app.services import legacy_import
from app.services.schedule import shop_today


def add_commands(group: argparse.ArgumentParser) -> None:
    command = group.add_subparsers(dest="command", required=True).add_parser(
        "import", help="dry run unless --apply; reads LEGACY_MONGO_URL / LEGACY_DB_NAME"
    )
    command.add_argument("--apply", action="store_true", help="write to this database")


async def run(db: AsyncDatabase, args: argparse.Namespace, settings: Settings) -> str:
    if settings.legacy_mongo_url is None:
        raise CliError("set LEGACY_MONGO_URL (read-only user of the old database) first")
    source_client = AsyncMongoClient(
        settings.legacy_mongo_url.get_secret_value(), tz_aware=True, timeoutMS=30_000
    )
    try:
        source = await legacy_import.read_source(source_client[settings.legacy_db_name])
    finally:
        await source_client.close()
    now = datetime.now(UTC)
    plan = legacy_import.build_plan(source, now, shop_today(now))
    if not args.apply:
        return "dry run, nothing written\n" + plan.summary()
    result = await legacy_import.apply_plan(db, plan, now, settings.customer_data_retention_days)
    return f"{plan.summary()}\n\napplied:\n{result.summary()}"
