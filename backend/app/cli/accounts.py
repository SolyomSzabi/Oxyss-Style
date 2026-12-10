"""python -m app.cli accounts ..."""

import argparse
import getpass
import sys

from pymongo.asynchronous.database import AsyncDatabase

from app.cli.common import CliError, state
from app.config import Settings
from app.models.auth import AccountCreate, check_password
from app.services import accounts


def add_commands(group: argparse.ArgumentParser) -> None:
    # No --password option on purpose: it would end up in shell history and process lists.
    cmds = group.add_subparsers(dest="command", required=True)

    create = cmds.add_parser(
        "create", help="create a login for an existing barber", allow_abbrev=False
    )
    create.add_argument("username")
    create.add_argument("--barber", dest="barber_id", required=True, help="barber id")
    create.add_argument("--admin", action="store_true", help="may manage all barbers and services")
    _add_password_source(create)

    reset = cmds.add_parser(
        "reset-password", help="set a new password and sign the user out", allow_abbrev=False
    )
    reset.add_argument("username")
    _add_password_source(reset)

    cmds.add_parser("deactivate", help="disable the login and invalidate its tokens").add_argument(
        "username"
    )
    cmds.add_parser("activate").add_argument("username")
    cmds.add_parser("list")


def _add_password_source(parser: argparse.ArgumentParser) -> None:
    parser.add_argument(
        "--password-stdin",
        action="store_true",
        help="read the password from one line of standard input instead of asking",
    )


def _read_password(args: argparse.Namespace) -> str:
    if args.password_stdin:
        return sys.stdin.readline().rstrip("\r\n")
    password = getpass.getpass("Password: ")
    if password != getpass.getpass("Repeat password: "):
        raise CliError("passwords do not match")
    return password


async def run(db: AsyncDatabase, args: argparse.Namespace, settings: Settings) -> str:
    if args.command == "create":
        password = _read_password(args)
        try:  # before building the model, so the typed password can never be echoed
            check_password(password)
        except ValueError as exc:
            raise CliError(str(exc)) from exc
        data = AccountCreate(
            username=args.username,
            barber_id=args.barber_id,
            is_admin=args.admin,
            password=password,
        )
        doc = await accounts.create_account(db, data)
        return f"created {doc['username']} for {doc['barber_id']}"
    username = args.username.strip().lower() if hasattr(args, "username") else ""
    if args.command == "reset-password":
        await accounts.reset_password(db, username, _read_password(args))
        return f"password of {username} changed; existing sessions are signed out"
    if args.command in ("deactivate", "activate"):
        await accounts.set_active(db, username, args.command == "activate")
        return f"{args.command}d {username}"
    return "\n".join(
        f"{d['username']}\t{d['barber_id']}\t{'admin' if d['is_admin'] else 'barber'}"
        f"\t{state(d['active'])}"
        for d in await accounts.list_accounts(db)
    )
