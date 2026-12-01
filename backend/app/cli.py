"""Admin CLI. Usage: python -m app.cli barbers {create,update,deactivate,list}"""

import argparse
import asyncio
import sys
from collections.abc import Sequence

from pydantic import ValidationError

from app.config import get_settings
from app.db import create_client, ensure_indexes
from app.models.barbers import BarberAdmin, BarberCreate, BarberUpdate
from app.services import barbers as barber_service


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    groups = parser.add_subparsers(dest="group", required=True)
    barbers = groups.add_parser("barbers", help="manage barbers")
    cmds = barbers.add_subparsers(dest="command", required=True)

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

    deactivate = cmds.add_parser("deactivate")
    deactivate.add_argument("id")

    cmds.add_parser("list")
    return parser


async def run(args: argparse.Namespace) -> int:
    settings = get_settings()
    client = create_client(settings)
    db = client[settings.db_name]
    try:
        await ensure_indexes(db)
        if args.command == "create":
            doc = await barber_service.create_barber(
                db,
                BarberCreate(
                    id=args.id,
                    name=args.name,
                    image_url=args.image_url or None,
                    sort_order=args.sort_order,
                ),
            )
            print(f"created {doc['_id']}")
        elif args.command == "update":
            fields: dict[str, object] = {}
            if args.name is not None:
                fields["name"] = args.name
            if args.image_url is not None:
                fields["image_url"] = args.image_url or None
            if args.sort_order is not None:
                fields["sort_order"] = args.sort_order
            if args.active is not None:
                fields["active"] = args.active
            doc = await barber_service.update_barber(db, args.id, BarberUpdate(**fields))
            if doc is None:
                print(f"barber not found: {args.id}", file=sys.stderr)
                return 1
            print(f"updated {args.id}")
        elif args.command == "deactivate":
            if not await barber_service.deactivate_barber(db, args.id):
                print(f"barber not found: {args.id}", file=sys.stderr)
                return 1
            print(f"deactivated {args.id}")
        else:
            cursor = db.barbers.find().sort([("sort_order", 1), ("name", 1)])
            for doc in await cursor.to_list(length=None):
                b = BarberAdmin.from_doc(doc)
                state = "active" if b.active else "inactive"
                print(f"{b.id}\t{b.name}\t{b.sort_order}\t{state}")
    except (ValidationError, barber_service.BarberAlreadyExistsError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    finally:
        await client.close()
    return 0


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    return asyncio.run(run(args))


if __name__ == "__main__":
    raise SystemExit(main())
