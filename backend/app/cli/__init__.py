"""Admin CLI. Usage: python -m app.cli <group> <command> ...

Login accounts exist only here: they are never created or changed over HTTP. Staff
endpoints (/api/staff/...) cover day-to-day work; this CLI stays for setup and admin.
Each group is a module with add_commands() for its arguments and run() for the work.
"""

import argparse
import asyncio
import sys
from collections.abc import Sequence

from pydantic import ValidationError

from app.cli import accounts, appointments, barbers, blocks, breaks, legacy, offers, services
from app.cli.common import CliError
from app.config import get_settings
from app.db import create_client, ensure_indexes
from app.services import accounts as account_service
from app.services import appointments as appointment_service
from app.services import availability, catalog
from app.services import barbers as barber_service

GROUPS = {
    "barbers": (barbers, "manage barbers"),
    "services": (services, "manage services"),
    "offers": (offers, "which barber offers which service"),
    "breaks": (breaks, "a barber's breaks within a day"),
    "blocks": (blocks, "close services between two dates"),
    "appointments": (appointments, "view and cancel bookings"),
    "accounts": (accounts, "staff login accounts"),
    "legacy": (legacy, "one-off import from the old site's database"),
}


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    groups = parser.add_subparsers(dest="group", required=True)
    for name, (module, summary) in GROUPS.items():
        module.add_commands(groups.add_parser(name, help=summary))
    return parser


async def run(args: argparse.Namespace) -> int:
    module, _ = GROUPS[args.group]
    settings = get_settings()
    client = create_client(settings)
    db = client[settings.db_name]
    try:
        await ensure_indexes(db)
        output = await module.run(db, args, settings)
    except ValidationError as exc:
        # Never print exc itself: it quotes the submitted values.
        problems = exc.errors(include_input=False, include_url=False, include_context=False)
        text = "; ".join(f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in problems)
        print(f"error: {text}", file=sys.stderr)
        return 1
    except (
        CliError,
        barber_service.BarberAlreadyExistsError,
        catalog.ServiceAlreadyExistsError,
        catalog.UnknownBarberOrServiceError,
        availability.OfferNotFoundError,
        appointment_service.AppointmentNotFoundError,
        appointment_service.InvalidTransitionError,
        account_service.AccountAlreadyExistsError,
        account_service.AccountNotFoundError,
        account_service.UnknownBarberError,
        account_service.InvalidPasswordError,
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
