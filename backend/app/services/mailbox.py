"""Remove the emails this app sent from the shop's Gmail mailbox (GDPR retention/erasure).

Why: every confirmation stays in the Gmail "Sent" folder, which would contradict the
12-month promise of the privacy policy. Purge and erase-on-request therefore also move
the app's own emails to the mailbox trash (Gmail empties it after 30 days).

How emails are found (nothing else may ever be touched):
1. The folders are found by their RFC 6154 special-use flags (\\Sent, \\Trash) in the LIST
   answer, never by name: Gmail localizes the names.
2. The server-side search only narrows the candidates, with plain ASCII criteria that
   Gmail handles reliably: FROM <our address> plus BEFORE <date> (purge) or TO <address>
   (erase). Gmail's SUBJECT/HEADER searches are fuzzy (word based) and non-ASCII needs
   literals, so they are not used to decide anything.
3. The decision is made client side on the real headers of each candidate: the message
   must carry `X-Oxyss-Mail: booking` (added to every email we send), have exactly one of
   our fixed subjects (all languages), be From our own address, and, for erasure, be
   addressed To the customer. All of it must hold; a mail written by hand in Gmail has
   no marker header.
4. Matches are moved with UID MOVE, or COPY + \\Deleted + UID EXPUNGE <uids> when the
   server has UIDPLUS (capabilities are re-read after login: Gmail only lists them then).
   Never a plain EXPUNGE, which would purge every \\Deleted mail in the folder; a server
   with neither MOVE nor UIDPLUS is an error. (\\Deleted + EXPUNGE alone would only remove
   Gmail's "Sent" label; the mail would stay in "All Mail".)

Failures never raise: the result says what happened, with the error type only (an IMAP
error text must never end up in logs next to credentials or addresses).
"""

import asyncio
import imaplib
import logging
import re
import ssl
import time
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from email import message_from_bytes, policy
from email.utils import parseaddr
from typing import Protocol

from app.config import Settings
from app.services.email_templates import CHANGE_SUBJECTS, SUBJECTS
from app.services.schedule import shop_today

logger = logging.getLogger(__name__)

MARKER_HEADER = "X-Oxyss-Mail"
MARKER_VALUE = "booking"
APP_SUBJECTS = frozenset(SUBJECTS.values()) | frozenset(CHANGE_SUBJECTS.values())

IMAP_TIMEOUT_SECONDS = 30
# Whole cleanup: a server that trickles data must not hang a scheduled purge. The session
# stops itself a little earlier, so its thread ends before the outer wait gives up.
OVERALL_TIMEOUT_SECONDS = 300
SESSION_DEADLINE_SECONDS = 270
BATCH = 100
_MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
_SAFE_CRITERION = re.compile(r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~@-]{1,254}")


class UnsupportedServerError(Exception):
    """The server can neither MOVE nor safely expunge single messages (UIDPLUS)."""


class MoveError(Exception):
    """A move stopped part way: `moved` messages are already in the trash."""

    def __init__(self, moved: int, cause: str) -> None:
        super().__init__(cause)
        self.moved, self.cause = moved, cause


@dataclass(frozen=True)
class Folder:
    name: str  # as the server sent it (modified UTF-7), usable as-is in SELECT
    flags: frozenset[str]  # lower-cased, e.g. "\\sent"


@dataclass(frozen=True)
class Search:
    """Server-side narrowing only; every candidate is re-checked on its headers."""

    sender: str
    before: date | None = None
    to: str | None = None


class ImapSession(Protocol):
    def list_folders(self) -> list[Folder]: ...
    def select(self, folder: str) -> None: ...
    def search(self, criteria: Search) -> list[int]: ...
    def fetch_headers(self, uids: list[int]) -> dict[int, bytes]: ...
    def move(self, uids: list[int], destination: str) -> None: ...
    def close(self) -> None: ...


@dataclass(frozen=True)
class MailboxResult:
    found: int = 0  # app emails matched
    moved: int = 0  # of those, moved to the trash (0 on a dry run)
    skipped: str | None = None  # why nothing was tried (email not configured)
    error: str | None = None  # exception type of a failure; the details are never kept

    def __add__(self, other: "MailboxResult") -> "MailboxResult":
        return MailboxResult(
            self.found + other.found,
            self.moved + other.moved,
            self.skipped or other.skipped,
            self.error or other.error,
        )


# --- real IMAP over SSL -------------------------------------------------------------

_LIST_LINE = re.compile(rb'^\((?P<flags>[^)]*)\) (?:"(?:[^"\\]|\\.)*"|NIL) (?P<name>.+)$')


def parse_list_line(line: bytes) -> Folder | None:
    """One line of a LIST answer, e.g. `(\\HasNoChildren \\Sent) "/" "[Gmail]/Sent Mail"`."""
    match = _LIST_LINE.match(line.strip())
    if match is None:
        return None
    name = match["name"].strip()
    if len(name) >= 2 and name.startswith(b'"') and name.endswith(b'"'):
        name = re.sub(rb"\\(.)", rb"\1", name[1:-1])
    flags = frozenset(f.decode("ascii", "replace").lower() for f in match["flags"].split())
    return Folder(name.decode("ascii", "replace"), flags)


def _quote(value: str) -> str:
    return '"' + value.replace("\\", "\\\\").replace('"', '\\"') + '"'


def imap_date(day: date) -> str:
    return f"{day.day:02d}-{_MONTHS[day.month - 1]}-{day.year}"  # locale independent


class ImapLibSession:
    def __init__(self, settings: Settings) -> None:
        if not (settings.email_username and settings.email_password):
            raise ValueError("email is not configured")
        self._conn = imaplib.IMAP4_SSL(
            settings.email_imap_host,
            settings.email_imap_port,
            ssl_context=ssl.create_default_context(),
            timeout=IMAP_TIMEOUT_SECONDS,
        )
        self._deadline = time.monotonic() + SESSION_DEADLINE_SECONDS
        self._conn.login(settings.email_username, settings.email_password.get_secret_value())
        self._refresh_capabilities()

    def _refresh_capabilities(self) -> None:
        # imaplib keeps the list from before login; Gmail only advertises MOVE and UIDPLUS after.
        data = self._ok(self._conn.capability())
        self._caps = (
            frozenset(data[0].decode("ascii", "replace").upper().split())
            if data and data[0]
            else frozenset()
        )

    def _ok(self, result: tuple[str, list]) -> list:
        if time.monotonic() > self._deadline:
            raise TimeoutError("mailbox cleanup took too long")
        if result[0] != "OK":
            raise imaplib.IMAP4.error("command refused")
        return result[1]

    def list_folders(self) -> list[Folder]:
        lines = self._ok(self._conn.list())
        parsed = (parse_list_line(x) for x in lines if isinstance(x, bytes))
        return [f for f in parsed if f is not None]

    def select(self, folder: str) -> None:
        self._ok(self._conn.select(_quote(folder)))

    def search(self, criteria: Search) -> list[int]:
        args = ["FROM", _quote(criteria.sender)]
        if criteria.before:
            args += ["BEFORE", imap_date(criteria.before)]
        if criteria.to:
            args += ["TO", _quote(criteria.to)]
        data = self._ok(self._conn.uid("SEARCH", *args))
        return [int(u) for u in (data[0] or b"").split()]

    def fetch_headers(self, uids: list[int]) -> dict[int, bytes]:
        found: dict[int, bytes] = {}
        spec = "(BODY.PEEK[HEADER.FIELDS (FROM TO SUBJECT X-OXYSS-MAIL)])"
        for i in range(0, len(uids), BATCH):
            ids = ",".join(map(str, uids[i : i + BATCH]))
            for part in self._ok(self._conn.uid("FETCH", ids, spec)):
                if isinstance(part, tuple) and (uid := re.search(rb"UID (\d+)", part[0])):
                    found[int(uid[1])] = part[1]
        return found

    def move(self, uids: list[int], destination: str) -> None:
        use_move = "MOVE" in self._caps
        if not use_move and "UIDPLUS" not in self._caps:
            # Without UIDPLUS only a plain EXPUNGE exists, which would purge every
            # \\Deleted mail of the folder, not just ours.
            raise UnsupportedServerError("neither MOVE nor UIDPLUS")
        moved = 0
        for i in range(0, len(uids), BATCH):
            batch = uids[i : i + BATCH]
            ids = ",".join(map(str, batch))
            try:
                if use_move:
                    self._ok(self._conn.uid("MOVE", ids, _quote(destination)))
                else:
                    self._ok(self._conn.uid("COPY", ids, _quote(destination)))
                    self._ok(self._conn.uid("STORE", ids, "+FLAGS.SILENT", r"(\Deleted)"))
                    self._ok(self._conn.uid("EXPUNGE", ids))
            except Exception as exc:
                raise MoveError(moved, type(exc).__name__) from exc
            moved += len(batch)

    def close(self) -> None:
        try:
            self._conn.logout()
        except (imaplib.IMAP4.error, OSError):
            pass


# --- the rules ----------------------------------------------------------------------


def _addresses(value: object) -> list[str]:
    return [a.addr_spec.lower() for a in getattr(value, "addresses", ())]


def is_app_mail(raw_headers: bytes, *, sender: str, recipient: str | None) -> bool:
    """True only for an email we sent: marker header, fixed subject, our sender, and (when
    given) this recipient."""
    msg = message_from_bytes(raw_headers, policy=policy.default)
    if str(msg.get(MARKER_HEADER, "")).strip().lower() != MARKER_VALUE:
        return False
    if str(msg.get("Subject", "")).strip() not in APP_SUBJECTS:
        return False
    if _addresses(msg.get("From")) != [sender.lower()]:
        return False
    return recipient is None or recipient.strip().lower() in _addresses(msg.get("To"))


def _folder_with(folders: Iterable[Folder], flag: str) -> str:
    for folder in folders:
        if flag in folder.flags:
            return folder.name
    raise LookupError(f"no folder flagged {flag}")


def _run(
    session: ImapSession, search: Search, recipient: str | None, sender: str, dry_run: bool
) -> MailboxResult:
    folders = session.list_folders()
    sent, trash = _folder_with(folders, "\\sent"), _folder_with(folders, "\\trash")
    session.select(sent)
    candidates = session.search(search)
    headers = session.fetch_headers(candidates) if candidates else {}
    matches = sorted(
        uid for uid, raw in headers.items() if is_app_mail(raw, sender=sender, recipient=recipient)
    )
    if matches and not dry_run:
        try:
            session.move(matches, trash)
        except MoveError as exc:  # keep what was moved so far
            return MailboxResult(found=len(matches), moved=exc.moved, error=exc.cause)
    return MailboxResult(found=len(matches), moved=0 if dry_run else len(matches))


SessionFactory = Callable[[Settings], ImapSession]


async def _clean(
    settings: Settings,
    search_for: Callable[[str], Search],
    recipient: str | None,
    *,
    dry_run: bool,
    factory: SessionFactory | None,
) -> MailboxResult:
    if not settings.email_enabled:
        logger.info("mailbox cleanup skipped: email is not configured")
        return MailboxResult(skipped="email not configured")
    sender = parseaddr(settings.email_from or "")[1]

    def work() -> MailboxResult:
        session = (factory or ImapLibSession)(settings)
        try:
            return _run(session, search_for(sender), recipient, sender, dry_run)
        finally:
            session.close()

    try:
        result = await asyncio.wait_for(asyncio.to_thread(work), OVERALL_TIMEOUT_SECONDS)
    except Exception as exc:  # imaplib/ssl/socket errors; never log their text
        logger.error("mailbox cleanup failed (%s)", type(exc).__name__)
        return MailboxResult(error=type(exc).__name__)
    if result.error:
        logger.error("mailbox cleanup failed (%s) after %d moved", result.error, result.moved)
    return result


async def purge_old_mail(
    settings: Settings,
    now: datetime,
    retention_days: int,
    *,
    dry_run: bool = False,
    factory: SessionFactory | None = None,
) -> MailboxResult:
    """Move app emails older than the retention period from Sent to Trash. IMAP BEFORE
    works on whole days, so a mail can go up to a day earlier than the exact cutoff."""
    cutoff = shop_today(now - timedelta(days=retention_days))
    return await _clean(
        settings, lambda s: Search(sender=s, before=cutoff), None, dry_run=dry_run, factory=factory
    )


async def erase_mail_to(
    settings: Settings,
    address: str,
    *,
    dry_run: bool = False,
    factory: SessionFactory | None = None,
) -> MailboxResult:
    """Move every app email sent to `address` from Sent to Trash."""
    address = address.strip().lower()
    # Only plain, quote-free addresses go into the server-side search; the exact check
    # happens on the headers either way.
    to = address if _SAFE_CRITERION.fullmatch(address) else None
    return await _clean(
        settings, lambda s: Search(sender=s, to=to), address, dry_run=dry_run, factory=factory
    )
