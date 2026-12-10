"""python -m app.cli blocks ..."""

import argparse
from datetime import UTC, date, datetime

from pymongo.asynchronous.database import AsyncDatabase

from app.cli.common import CliError
from app.config import Settings
from app.models.availability import BlockCreate
from app.models.services import ServiceCategory
from app.services import availability
from app.services.schedule import shop_today


def add_commands(group: argparse.ArgumentParser) -> None:
    cmds = group.add_subparsers(dest="command", required=True)

    add = cmds.add_parser(
        "add",
        help="no --barber/--service/--category closes the whole shop; each one narrows it",
    )
    add.add_argument("--from", dest="start_date", required=True, help="YYYY-MM-DD")
    add.add_argument("--to", dest="end_date", required=True, help="YYYY-MM-DD, inclusive")
    add.add_argument("--barber", dest="barber_id")
    target = add.add_mutually_exclusive_group()
    target.add_argument("--service", dest="service_id")
    target.add_argument("--category", choices=[c.value for c in ServiceCategory])
    add.add_argument("--reason")

    cmds.add_parser("remove").add_argument("id")
    cmds.add_parser("list")


async def run(db: AsyncDatabase, args: argparse.Namespace, settings: Settings) -> str:
    if args.command == "add":
        data = BlockCreate(
            start_date=args.start_date,
            end_date=args.end_date,
            barber_id=args.barber_id,
            service_id=args.service_id,
            category=args.category,
            reason=args.reason,
        )
        return f"added block {(await availability.create_block(db, data))['_id']}"
    if args.command == "remove":
        if not await availability.delete_block(db, args.id):
            raise CliError(f"block not found: {args.id}")
        return f"removed block {args.id}"
    today: date = shop_today(datetime.now(UTC))
    lines = []
    for b in await availability.list_blocks(db, today):
        scope = " ".join(
            f"{key}={b[key]}" for key in ("barber_id", "service_id", "category") if b.get(key)
        )
        lines.append(
            f"{b['_id']}\t{b['start_date']}..{b['end_date']}\t{scope or 'whole shop'}"
            f"\t{b.get('reason') or ''}"
        )
    return "\n".join(lines)
