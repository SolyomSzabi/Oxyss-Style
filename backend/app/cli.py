"""Admin CLI. Usage: python -m app.cli <group> <command> ...

Groups: barbers, services, offers, breaks, blocks, appointments, accounts, legacy.

Login accounts exist only here: they are never created or changed over HTTP. Staff
endpoints (/api/staff/...) cover day-to-day work; this CLI stays for setup and admin.
"""

import argparse
import asyncio
import getpass
import sys
from collections.abc import Sequence
from datetime import UTC, date, datetime
from typing import Any

from pydantic import ValidationError
from pymongo import AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase

from app.config import get_settings
from app.db import create_client, ensure_indexes
from app.models.appointments import AppointmentUpdate, Status, service_ids_of
from app.models.auth import AccountCreate, check_password
from app.models.availability import BlockCreate, BreakCreate
from app.models.barbers import BarberAdmin, BarberCreate, BarberUpdate
from app.models.common import from_minor
from app.models.services import OfferSet, ServiceCategory, ServiceCreate, ServiceUpdate
from app.services import accounts, appointments, availability, catalog, legacy_import, mailbox
from app.services import barbers as barber_service
from app.services.schedule import SHOP_TZ, day_bounds, shop_today

LANGS = ("ro", "hu", "en")


class CliError(Exception):
    """A user-facing error: printed to stderr, exit code 1."""


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    groups = parser.add_subparsers(dest="group", required=True)
    _add_barber_commands(groups.add_parser("barbers", help="manage barbers"))
    _add_service_commands(groups.add_parser("services", help="manage services"))
    _add_offer_commands(groups.add_parser("offers", help="which barber offers which service"))
    _add_break_commands(groups.add_parser("breaks", help="a barber's breaks within a day"))
    _add_block_commands(groups.add_parser("blocks", help="close services between two dates"))
    _add_appointment_commands(groups.add_parser("appointments", help="view and cancel bookings"))
    _add_account_commands(groups.add_parser("accounts", help="staff login accounts"))
    legacy = groups.add_parser("legacy", help="one-off import from the old site's database")
    legacy_import = legacy.add_subparsers(dest="command", required=True).add_parser(
        "import", help="dry run unless --apply; reads LEGACY_MONGO_URL / LEGACY_DB_NAME"
    )
    legacy_import.add_argument("--apply", action="store_true", help="write to this database")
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


def _add_break_commands(group: argparse.ArgumentParser) -> None:
    cmds = group.add_subparsers(dest="command", required=True)

    add = cmds.add_parser("add")
    add.add_argument("barber_id")
    add.add_argument("--date", required=True, help="YYYY-MM-DD")
    add.add_argument("--start", required=True, help="HH:MM")
    add.add_argument("--end", required=True, help="HH:MM")
    add.add_argument("--title", default="Break")

    cmds.add_parser("remove").add_argument("id")
    cmds.add_parser("list").add_argument("barber_id")


def _add_block_commands(group: argparse.ArgumentParser) -> None:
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


def _add_appointment_commands(group: argparse.ArgumentParser) -> None:
    cmds = group.add_subparsers(dest="command", required=True)

    list_ = cmds.add_parser("list", help="a barber's appointments for one day")
    list_.add_argument("barber_id")
    list_.add_argument("--date", type=date.fromisoformat, help="YYYY-MM-DD, default today")

    cmds.add_parser("cancel").add_argument("id")

    purge = cmds.add_parser("purge", help="erase customer contact data past the retention period")
    purge.add_argument("--dry-run", action="store_true", help="only print how many would change")

    erase = cmds.add_parser(
        "erase",
        help="GDPR request: anonymize all appointments of one customer, cancel upcoming ones. "
        "Verify the requester's identity first: anyone can book with someone else's phone "
        "number or email.",
    )
    erase.add_argument("--phone")
    erase.add_argument("--email")
    erase.add_argument(
        "--include-mail",
        action="store_true",
        help="also move sent emails to every address stored on the matched appointments to "
        "the mailbox trash (an erase by --email always cleans the mail to that address). "
        "Only after verifying that the requester owns those appointments.",
    )
    erase.add_argument("--dry-run", action="store_true", help="only print what would change")


def _add_account_commands(group: argparse.ArgumentParser) -> None:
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


async def _breaks(db: AsyncDatabase, args: argparse.Namespace) -> str:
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


async def _blocks(db: AsyncDatabase, args: argparse.Namespace) -> str:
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


async def _appointments(db: AsyncDatabase, args: argparse.Namespace) -> str:
    now = datetime.now(UTC)
    if args.command == "cancel":
        await appointments.update_appointment(
            db, args.id, AppointmentUpdate(status=Status.CANCELLED), now, acting_barber_id=None
        )
        return f"cancelled {args.id}"
    if args.command == "purge":
        count = await appointments.purge_customer_data(
            db,
            now,
            get_settings().customer_data_retention_days,
            dry_run=args.dry_run,
        )
        mail = await mailbox.purge_old_mail(
            get_settings(),
            now,
            get_settings().customer_data_retention_days,
            dry_run=args.dry_run,
        )
        head = str(count) if args.dry_run else f"anonymized {count}"
        return _with_mailbox(head, mail, args.dry_run)
    if args.command == "erase":
        try:
            result = await appointments.erase_customer_data(
                db, now, phone=args.phone, email=args.email, dry_run=args.dry_run
            )
        except ValueError as exc:  # no phone/email given, or an invalid phone number
            raise CliError(str(exc)) from exc
        verb = "would anonymize" if args.dry_run else "anonymized"
        head = (
            f"{verb} {result.anonymized} appointment(s); "
            f"{result.cancelled} upcoming one(s) {'would be ' if args.dry_run else ''}cancelled"
        )
        # The typed address is always cleaned. The addresses found on the appointments only
        # with --include-mail (someone may have booked with a stranger's email and their own
        # phone). Only counts are printed, never addresses.
        head += f"\naddresses on the matched appointments: {len(result.emails)}"
        addresses = {args.email.strip().lower()} if args.email else set()
        if args.include_mail:
            addresses |= set(result.emails)
        if not addresses:
            return head + "\nmailbox: not cleaned (add --include-mail after verifying identity)"
        mail = mailbox.MailboxResult()
        for address in sorted(addresses):
            mail += await mailbox.erase_mail_to(get_settings(), address, dry_run=args.dry_run)
        return _with_mailbox(head, mail, args.dry_run)
    start, end = day_bounds(args.date or shop_today(now))
    lines = []
    for a in await appointments.list_appointments(db, args.barber_id, start, end):
        begin, finish = a["start"].astimezone(SHOP_TZ), a["end"].astimezone(SHOP_TZ)
        fields = (
            str(a["_id"]),
            f"{begin:%Y-%m-%d %H:%M}-{finish:%H:%M}",
            a["status"],
            "+".join(service_ids_of(a)),
            # Anonymized appointments (purge/erase) have no contact details left.
            a.get("customer_name") or "(anonymized)",
            a.get("customer_phone") or "-",
        )
        lines.append("\t".join(fields))
    return "\n".join(lines)


def _with_mailbox(head: str, mail: mailbox.MailboxResult, dry_run: bool) -> str:
    """Add the mailbox counts to the output. A failed cleanup prints the database result
    first, then fails the command, so a scheduled job notices and the next run retries."""
    if mail.skipped:
        line = f"mailbox: skipped ({mail.skipped})"
    elif mail.error:
        print(f"{head}\nmailbox: FAILED ({mail.error}) after {mail.moved} moved to the trash")
        raise CliError("mailbox cleanup failed; run the command again")
    elif dry_run:
        line = f"mailbox: {mail.found} email(s) would be moved to the trash"
    else:
        line = f"mailbox: {mail.moved} email(s) moved to the trash"
    return f"{head}\n{line}"


async def _accounts(db: AsyncDatabase, args: argparse.Namespace) -> str:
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
        f"\t{_state(d['active'])}"
        for d in await accounts.list_accounts(db)
    )


def _state(active: bool) -> str:
    return "active" if active else "inactive"


async def _legacy(db: AsyncDatabase, args: argparse.Namespace) -> str:
    settings = get_settings()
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


_HANDLERS = {
    "barbers": _barbers,
    "services": _services,
    "offers": _offers,
    "breaks": _breaks,
    "blocks": _blocks,
    "appointments": _appointments,
    "accounts": _accounts,
    "legacy": _legacy,
}


async def run(args: argparse.Namespace) -> int:
    settings = get_settings()
    client = create_client(settings)
    db = client[settings.db_name]
    try:
        await ensure_indexes(db)
        output = await _HANDLERS[args.group](db, args)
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
        appointments.AppointmentNotFoundError,
        appointments.InvalidTransitionError,
        accounts.AccountAlreadyExistsError,
        accounts.AccountNotFoundError,
        accounts.UnknownBarberError,
        accounts.InvalidPasswordError,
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
