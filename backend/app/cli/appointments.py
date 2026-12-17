"""python -m app.cli appointments ..."""

import argparse
from datetime import UTC, date, datetime

from pymongo.asynchronous.database import AsyncDatabase

from app.cli.common import CliError
from app.config import Settings
from app.models.appointments import AppointmentUpdate, Status, service_ids_of
from app.services import appointments, blocklist, customer_data, mailbox
from app.services.schedule import SHOP_TZ, day_bounds, shop_today


def add_commands(group: argparse.ArgumentParser) -> None:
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
    erase.add_argument(
        "--include-blocklist",
        action="store_true",
        help="also lift the online booking block of this phone number and email address",
    )
    erase.add_argument("--dry-run", action="store_true", help="only print what would change")


async def run(db: AsyncDatabase, args: argparse.Namespace, settings: Settings) -> str:
    now = datetime.now(UTC)
    if args.command == "cancel":
        await appointments.update_appointment(
            db, args.id, AppointmentUpdate(status=Status.CANCELLED), now, acting_barber_id=None
        )
        return f"cancelled {args.id}"
    if args.command == "purge":
        return await _purge(db, args, settings, now)
    if args.command == "erase":
        return await _erase(db, args, settings, now)
    return await _list(db, args, now)


async def _purge(
    db: AsyncDatabase, args: argparse.Namespace, settings: Settings, now: datetime
) -> str:
    count = await customer_data.purge_customer_data(
        db,
        now,
        settings.customer_data_retention_days,
        dry_run=args.dry_run,
    )
    mail = await mailbox.purge_old_mail(
        settings,
        now,
        settings.customer_data_retention_days,
        dry_run=args.dry_run,
    )
    head = str(count) if args.dry_run else f"anonymized {count}"
    return _with_mailbox(head, mail, args.dry_run)


async def _erase(
    db: AsyncDatabase, args: argparse.Namespace, settings: Settings, now: datetime
) -> str:
    try:
        result = await customer_data.erase_customer_data(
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
    keep = args.dry_run or not args.include_blocklist
    blocks = await blocklist.erase(db, args.phone, addresses, dry_run=keep)
    if blocks:
        done = "would be removed" if args.dry_run else "removed"
        head += f"\nblocklist: {blocks} " + (
            done if args.include_blocklist else "kept (add --include-blocklist to remove)"
        )
    if not addresses:
        return head + "\nmailbox: not cleaned (add --include-mail after verifying identity)"
    mail = mailbox.MailboxResult()
    for address in sorted(addresses):
        mail += await mailbox.erase_mail_to(settings, address, dry_run=args.dry_run)
    return _with_mailbox(head, mail, args.dry_run)


async def _list(db: AsyncDatabase, args: argparse.Namespace, now: datetime) -> str:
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
