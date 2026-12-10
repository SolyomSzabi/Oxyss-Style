"""python -m app.cli breaks ..."""

import argparse
from datetime import UTC, datetime

from pymongo.asynchronous.database import AsyncDatabase

from app.cli.common import CliError
from app.config import Settings
from app.models.availability import BreakCreate
from app.services import availability
from app.services.schedule import SHOP_TZ


def add_commands(group: argparse.ArgumentParser) -> None:
    cmds = group.add_subparsers(dest="command", required=True)

    add = cmds.add_parser("add")
    add.add_argument("barber_id")
    add.add_argument("--date", required=True, help="YYYY-MM-DD")
    add.add_argument("--start", required=True, help="HH:MM")
    add.add_argument("--end", required=True, help="HH:MM")
    add.add_argument("--title", default="Break")

    cmds.add_parser("remove").add_argument("id")
    cmds.add_parser("list").add_argument("barber_id")


async def run(db: AsyncDatabase, args: argparse.Namespace, settings: Settings) -> str:
    if args.command == "add":
        data = BreakCreate(
            barber_id=args.barber_id,
            date=args.date,
            start_time=args.start,
            end_time=args.end,
            title=args.title,
        )
        return f"added break {(await availability.create_break(db, data))['_id']}"
    if args.command == "remove":
        if not await availability.delete_break(db, args.id):
            raise CliError(f"break not found: {args.id}")
        return f"removed break {args.id}"
    lines = []
    for b in await availability.list_breaks(db, args.barber_id, datetime.now(UTC)):
        start, end = b["start"].astimezone(SHOP_TZ), b["end"].astimezone(SHOP_TZ)
        lines.append(f"{b['_id']}\t{start:%Y-%m-%d %H:%M}-{end:%H:%M}\t{b['title']}")
    return "\n".join(lines)
