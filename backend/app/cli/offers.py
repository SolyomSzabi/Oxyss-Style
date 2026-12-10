"""python -m app.cli offers ..."""

import argparse

from pymongo.asynchronous.database import AsyncDatabase

from app.cli.common import CliError
from app.config import Settings
from app.models.common import from_minor
from app.models.services import OfferSet
from app.services import catalog


def add_commands(group: argparse.ArgumentParser) -> None:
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


async def run(db: AsyncDatabase, args: argparse.Namespace, settings: Settings) -> str:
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
