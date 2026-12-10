"""python -m app.cli barbers ..."""

import argparse
from typing import Any

from pymongo.asynchronous.database import AsyncDatabase

from app.cli.common import CliError, state
from app.config import Settings
from app.models.barbers import BarberAdmin, BarberCreate, BarberUpdate
from app.services import barbers as barber_service


def add_commands(group: argparse.ArgumentParser) -> None:
    cmds = group.add_subparsers(dest="command", required=True)

    create = cmds.add_parser("create")
    create.add_argument("id")
    create.add_argument("--name", required=True)
    create.add_argument("--image-url")
    create.add_argument("--sort-order", type=int, default=0)

    update = cmds.add_parser("update")
    update.add_argument("id")
    update.add_argument("--name")
    update.add_argument("--image-url", help="use an empty string to clear")
    update.add_argument("--sort-order", type=int)
    update.add_argument("--active", action=argparse.BooleanOptionalAction)

    cmds.add_parser("deactivate").add_argument("id")
    cmds.add_parser("list")


async def run(db: AsyncDatabase, args: argparse.Namespace, settings: Settings) -> str:
    if args.command == "create":
        data = BarberCreate(
            id=args.id,
            name=args.name,
            image_url=args.image_url or None,
            sort_order=args.sort_order,
        )
        return f"created {(await barber_service.create_barber(db, data))['_id']}"
    if args.command == "update":
        fields: dict[str, Any] = {}
        if args.name is not None:
            fields["name"] = args.name
        if args.image_url is not None:
            fields["image_url"] = args.image_url or None
        if args.sort_order is not None:
            fields["sort_order"] = args.sort_order
        if args.active is not None:
            fields["active"] = args.active
        if await barber_service.update_barber(db, args.id, BarberUpdate(**fields)) is None:
            raise CliError(f"barber not found: {args.id}")
        return f"updated {args.id}"
    if args.command == "deactivate":
        if not await barber_service.deactivate_barber(db, args.id):
            raise CliError(f"barber not found: {args.id}")
        return f"deactivated {args.id}"
    cursor = db.barbers.find().sort([("sort_order", 1), ("name", 1)])
    lines = []
    for doc in await cursor.to_list(length=None):
        b = BarberAdmin.from_doc(doc)
        lines.append(f"{b.id}\t{b.name}\t{b.sort_order}\t{state(b.active)}")
    return "\n".join(lines)
