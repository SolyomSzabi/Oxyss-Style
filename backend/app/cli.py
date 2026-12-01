"""Admin CLI. Usage: python -m app.cli {barbers,services,offers} <command> ...

There are no public write endpoints; barbers, services and offers are managed here.
"""

import argparse
import asyncio
import sys
from collections.abc import Sequence
from typing import Any

from pydantic import ValidationError
from pymongo.asynchronous.database import AsyncDatabase

from app.config import get_settings
from app.db import create_client, ensure_indexes
from app.models.barbers import BarberAdmin, BarberCreate, BarberUpdate
from app.models.common import from_minor
from app.models.services import OfferSet, ServiceCategory, ServiceCreate, ServiceUpdate
from app.services import barbers as barber_service
from app.services import catalog

LANGS = ("ro", "hu", "en")


class CliError(Exception):
    """A user-facing error: printed to stderr, exit code 1."""


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    groups = parser.add_subparsers(dest="group", required=True)
    _add_barber_commands(groups.add_parser("barbers", help="manage barbers"))
    _add_service_commands(groups.add_parser("services", help="manage services"))
    _add_offer_commands(groups.add_parser("offers", help="which barber offers which service"))
    return parser


def _add_barber_commands(group: argparse.ArgumentParser) -> None:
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


def _add_localized(parser: argparse.ArgumentParser, field: str, *, required: bool) -> None:
    for lang in LANGS:
        parser.add_argument(f"--{field}-{lang}", required=required)


def _add_service_commands(group: argparse.ArgumentParser) -> None:
    cmds = group.add_subparsers(dest="command", required=True)
    categories = [c.value for c in ServiceCategory]

    create = cmds.add_parser("create")
    create.add_argument("id")
    _add_localized(create, "name", required=True)
    _add_localized(create, "description", required=False)
    create.add_argument("--category", choices=categories, required=True)
    create.add_argument("--duration", type=int, required=True, help="minutes")
    create.add_argument("--price", required=True, help="base price in RON, e.g. 35 or 35.50")
    create.add_argument("--after-hours-price", help="price when booked after closing time")
    create.add_argument("--sort-order", type=int, default=0)

    update = cmds.add_parser("update")
    update.add_argument("id")
    _add_localized(update, "name", required=False)
    _add_localized(update, "description", required=False)
    update.add_argument("--clear-description", action="store_true")
    update.add_argument("--category", choices=categories)
    update.add_argument("--duration", type=int)
    update.add_argument("--price")
    update.add_argument("--after-hours-price", help="use an empty string to clear")
    update.add_argument("--sort-order", type=int)
    update.add_argument("--active", action=argparse.BooleanOptionalAction)

    cmds.add_parser("deactivate").add_argument("id")
    cmds.add_parser("list")


def _add_offer_commands(group: argparse.ArgumentParser) -> None:
    cmds = group.add_subparsers(dest="command", required=True)

    set_ = cmds.add_parser("set", help="offer a service at a barber (creates or replaces)")
    set_.add_argument("barber_id")
    set_.add_argument("service_id")
    set_.add_argument("--price", help="barber's own price in RON; omit to use the base price")
    set_.add_argument("--duration", type=int, help="barber's own minutes; omit for the default")

    remove = cmds.add_parser("remove")
    remove.add_argument("barber_id")
    remove.add_argument("service_id")

    cmds.add_parser("list").add_argument("barber_id")


def _localized(args: argparse.Namespace, field: str) -> dict[str, str] | None:
    """All three languages, none, or a CliError if only some were given."""
    values = {lang: getattr(args, f"{field}_{lang}") for lang in LANGS}
    given = [v for v in values.values() if v is not None]
    if not given:
        return None
    if len(given) != len(LANGS):
        raise CliError(f"give --{field}-ro, --{field}-hu and --{field}-en together")
    return values


async def _barbers(db: AsyncDatabase, args: argparse.Namespace) -> str:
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
        lines.append(f"{b.id}\t{b.name}\t{b.sort_order}\t{_state(b.active)}")
    return "\n".join(lines)


async def _services(db: AsyncDatabase, args: argparse.Namespace) -> str:
    if args.command == "create":
        data = ServiceCreate(
            id=args.id,
            name=_localized(args, "name"),
            description=_localized(args, "description"),
            category=args.category,
            duration_minutes=args.duration,
            base_price=args.price,
            after_hours_price=args.after_hours_price or None,
            sort_order=args.sort_order,
        )
        return f"created {(await catalog.create_service(db, data))['_id']}"
    if args.command == "update":
        fields: dict[str, Any] = {}
        if (name := _localized(args, "name")) is not None:
            fields["name"] = name
        if (description := _localized(args, "description")) is not None:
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
        f"{from_minor(d['base_price_minor']):.2f} RON\t{_state(d['active'])}"
        for d in docs
    )


async def _offers(db: AsyncDatabase, args: argparse.Namespace) -> str:
    if args.command == "set":
        data = OfferSet(
            barber_id=args.barber_id,
            service_id=args.service_id,
            price=args.price,
            duration_minutes=args.duration,
        )
        await catalog.set_offer(db, data)
        return f"{args.barber_id} offers {args.service_id}"
    if args.command == "remove":
        if not await catalog.remove_offer(db, args.barber_id, args.service_id):
            raise CliError(f"no such offer: {args.barber_id} {args.service_id}")
        return f"{args.barber_id} no longer offers {args.service_id}"
    offers = await catalog.list_barber_offers(db, args.barber_id)
    return "\n".join(
        f"{o.service['_id']}\t{from_minor(o.price_minor):.2f} RON\t{o.duration_minutes}min"
        for o in offers
    )


def _state(active: bool) -> str:
    return "active" if active else "inactive"


_HANDLERS = {"barbers": _barbers, "services": _services, "offers": _offers}


async def run(args: argparse.Namespace) -> int:
    settings = get_settings()
    client = create_client(settings)
    db = client[settings.db_name]
    try:
        await ensure_indexes(db)
        output = await _HANDLERS[args.group](db, args)
    except (
        CliError,
        ValidationError,
        barber_service.BarberAlreadyExistsError,
        catalog.ServiceAlreadyExistsError,
        catalog.UnknownBarberOrServiceError,
    ) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    finally:
        await client.close()
    if output:
        print(output)
    return 0


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    return asyncio.run(run(args))


if __name__ == "__main__":
    raise SystemExit(main())
