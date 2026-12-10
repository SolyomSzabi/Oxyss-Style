"""python -m app.cli services ..."""

import argparse
from typing import Any

from pymongo.asynchronous.database import AsyncDatabase

from app.cli.common import CliError, add_localized, localized, state
from app.config import Settings
from app.models.common import from_minor
from app.models.services import ServiceCategory, ServiceCreate, ServiceUpdate
from app.services import catalog


def add_commands(group: argparse.ArgumentParser) -> None:
    cmds = group.add_subparsers(dest="command", required=True)
    categories = [c.value for c in ServiceCategory]

    create = cmds.add_parser("create")
    create.add_argument("id")
    add_localized(create, "name", required=True)
    add_localized(create, "description", required=False)
    create.add_argument("--category", choices=categories, required=True)
    create.add_argument("--duration", type=int, required=True, help="minutes")
    create.add_argument("--price", required=True, help="base price in RON, e.g. 35 or 35.50")
    create.add_argument("--after-hours-price", help="price when booked after closing time")
    create.add_argument("--sort-order", type=int, default=0)

    update = cmds.add_parser("update")
    update.add_argument("id")
    add_localized(update, "name", required=False)
    add_localized(update, "description", required=False)
    update.add_argument("--clear-description", action="store_true")
    update.add_argument("--category", choices=categories)
    update.add_argument("--duration", type=int)
    update.add_argument("--price")
    update.add_argument("--after-hours-price", help="use an empty string to clear")
    update.add_argument("--sort-order", type=int)
    update.add_argument("--active", action=argparse.BooleanOptionalAction)

    cmds.add_parser("deactivate").add_argument("id")
    cmds.add_parser("list")


async def run(db: AsyncDatabase, args: argparse.Namespace, settings: Settings) -> str:
    if args.command == "create":
        data = ServiceCreate(
            id=args.id,
            name=localized(args, "name"),
            description=localized(args, "description"),
            category=args.category,
            duration_minutes=args.duration,
            base_price=args.price,
            after_hours_price=args.after_hours_price or None,
            sort_order=args.sort_order,
        )
        return f"created {(await catalog.create_service(db, data))['_id']}"
    if args.command == "update":
        fields: dict[str, Any] = {}
        if (name := localized(args, "name")) is not None:
            fields["name"] = name
        if (description := localized(args, "description")) is not None:
            fields["description"] = description
        if args.clear_description:
            fields["description"] = None
        optional = {
            "category": args.category,
            "duration_minutes": args.duration,
            "base_price": args.price,
            "sort_order": args.sort_order,
            "active": args.active,
        }
        fields.update({k: v for k, v in optional.items() if v is not None})
        if args.after_hours_price is not None:
            fields["after_hours_price"] = args.after_hours_price or None
        if await catalog.update_service(db, args.id, ServiceUpdate(**fields)) is None:
            raise CliError(f"service not found: {args.id}")
        return f"updated {args.id}"
    if args.command == "deactivate":
        if not await catalog.deactivate_service(db, args.id):
            raise CliError(f"service not found: {args.id}")
        return f"deactivated {args.id}"
    docs = await db.services.find().sort(catalog.SERVICE_ORDER).to_list(length=None)
    return "\n".join(
        f"{d['_id']}\t{d['name']['en']}\t{d['category']}\t{d['duration_minutes']}min\t"
        f"{from_minor(d['base_price_minor']):.2f} RON\t{state(d['active'])}"
        for d in docs
    )
