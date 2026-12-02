"""Moving the app's sent emails to the mailbox trash. A fake IMAP session, no network."""

import logging
import time as clock
from datetime import UTC, date, datetime, time

import pytest
from pydantic import SecretStr
from pymongo.asynchronous.database import AsyncDatabase

from app import cli
from app.config import Settings
from app.services import mailbox
from app.services.email_templates import CHANGE_SUBJECTS, SUBJECTS
from app.services.mailbox import Folder, MailboxResult, Search
from app.services.notifications import build_change, build_confirmation
from app.services.schedule import local
from tests.test_appointments import make
from tests.test_availability import MONDAY, seed

SHOP = "shop@example.com"
NOW = datetime(2027, 12, 15, 10, 0, tzinfo=UTC)


@pytest.fixture
def mail_settings(settings: Settings) -> Settings:
    return settings.model_copy(
        update={
            "email_username": SHOP,
            "email_password": SecretStr("app-password-123"),
            "email_from": f"Oxyss <{SHOP}>",
        }
    )


def headers(
    *,
    to: str = "ion@example.com",
    subject: str = SUBJECTS["en"],
    sender: str = f"Oxyss <{SHOP}>",
    marker: str | None = "booking",
) -> bytes:
    lines = [f"From: {sender}", f"To: {to}", f"Subject: {subject}"]
    if marker:
        lines.append(f"X-Oxyss-Mail: {marker}")
    return ("\r\n".join(lines) + "\r\n\r\n").encode()


# Gmail with the interface language set to Hungarian: the names are localized.
HUNGARIAN = [
    Folder("INBOX", frozenset()),
    Folder("[Gmail]/Elk&APw-ld&APY-tt levelek", frozenset({"\\hasnochildren", "\\sent"})),
    Folder("[Gmail]/Kuka", frozenset({"\\trash"})),
]


class FakeSession:
    """Answers like a server that cannot narrow the search: everything is a candidate."""

    def __init__(self, messages: dict[int, bytes], folders: list[Folder] = HUNGARIAN) -> None:
        self.messages, self.folders = messages, folders
        self.selected: str | None = None
        self.searches: list[Search] = []
        self.moves: list[tuple[list[int], str]] = []
        self.closed = False

    def list_folders(self) -> list[Folder]:
        return self.folders

    def select(self, folder: str) -> None:
        self.selected = folder

    def search(self, criteria: Search) -> list[int]:
        self.searches.append(criteria)
        return sorted(self.messages)

    def fetch_headers(self, uids: list[int]) -> dict[int, bytes]:
        return {u: self.messages[u] for u in uids}

    def move(self, uids: list[int], destination: str) -> None:
        self.moves.append((uids, destination))

    def close(self) -> None:
        self.closed = True


def run_with(session: FakeSession):
    return lambda _settings: session


# --- folder discovery and the move target ----------------------------------------------


async def test_localized_folders_are_found_by_their_flags(mail_settings: Settings):
    session = FakeSession({1: headers()})

    result = await mailbox.erase_mail_to(
        mail_settings, "ion@example.com", factory=run_with(session)
    )

    assert result == MailboxResult(found=1, moved=1)
    assert session.selected == "[Gmail]/Elk&APw-ld&APY-tt levelek"
    assert session.moves == [([1], "[Gmail]/Kuka")] and session.closed


def test_list_lines_are_parsed():
    line = rb'(\HasNoChildren \Sent) "/" "[Gmail]/Sent Mail"'
    assert mailbox.parse_list_line(line) == Folder(
        "[Gmail]/Sent Mail", frozenset({"\\hasnochildren", "\\sent"})
    )
    assert mailbox.parse_list_line(rb'(\Trash) "/" Trash') == Folder(
        "Trash", frozenset({"\\trash"})
    )
    assert mailbox.parse_list_line(rb"garbage") is None


async def test_a_missing_trash_folder_is_an_error_and_nothing_moves(
    mail_settings: Settings, caplog: pytest.LogCaptureFixture
):
    session = FakeSession({1: headers()}, folders=HUNGARIAN[:2])

    with caplog.at_level(logging.ERROR):
        result = await mailbox.erase_mail_to(
            mail_settings, "ion@example.com", factory=run_with(session)
        )

    assert result.error == "LookupError" and session.moves == [] and session.closed
    assert "ion@example.com" not in caplog.text


# --- what may be moved ----------------------------------------------------------------


async def test_only_our_own_emails_to_that_recipient_match(mail_settings: Settings):
    session = FakeSession(
        {
            1: headers(),  # ours
            2: headers(subject=CHANGE_SUBJECTS["hu"]),  # ours, change email
            3: headers(to="other@example.com"),  # another customer
            4: headers(marker=None),  # same subject but typed by hand
            5: headers(subject="Dinner on Friday"),  # the owner's own mail
            6: headers(sender="Someone <someone@example.com>"),  # another sender
            7: headers(to="ion@example.com.evil.test"),  # only looks like the address
            8: headers(marker="newsletter"),
            9: headers(to="Ion <ION@example.com>, a@example.com"),  # case and display name
        }
    )

    result = await mailbox.erase_mail_to(
        mail_settings, " Ion@Example.com ", factory=run_with(session)
    )

    assert session.moves == [([1, 2, 9], "[Gmail]/Kuka")] and result.moved == 3
    assert session.searches == [Search(sender=SHOP, to="ion@example.com")]


async def test_old_emails_are_searched_by_the_retention_cutoff(mail_settings: Settings):
    session = FakeSession({1: headers(to="a@example.com"), 2: headers(to="b@example.com")})

    result = await mailbox.purge_old_mail(mail_settings, NOW, 365, factory=run_with(session))

    assert session.searches == [Search(sender=SHOP, before=date(2026, 12, 15))]
    assert result.moved == 2 and session.moves == [([1, 2], "[Gmail]/Kuka")]


def test_imap_dates_do_not_depend_on_the_locale():
    assert mailbox.imap_date(date(2026, 3, 5)) == "05-Mar-2026"


def test_the_emails_we_build_carry_the_marker_and_a_known_subject():
    doc = {
        "lang": "hu",
        "start": local(MONDAY, time(10)),
        "service_name": {"ro": "Tuns", "hu": "Hajvágás", "en": "Haircut"},
        "barber_name": "Amy",
        "price_minor": 6000,
        "customer_email": "ion@example.com",
    }
    for msg in (
        build_confirmation(doc, sender=SHOP, shop_phone=None),
        build_change(doc, sender=SHOP, shop_phone=None),
    ):
        assert mailbox.is_app_mail(msg.as_bytes(), sender=SHOP, recipient="ion@example.com")


# --- dry run, not configured, failures ---------------------------------------------------


async def test_dry_run_counts_without_moving(mail_settings: Settings):
    session = FakeSession({1: headers(), 2: headers()})

    result = await mailbox.erase_mail_to(
        mail_settings, "ion@example.com", dry_run=True, factory=run_with(session)
    )

    assert result == MailboxResult(found=2, moved=0) and session.moves == []


async def test_nothing_is_tried_when_email_is_not_configured(
    settings: Settings, caplog: pytest.LogCaptureFixture
):
    def boom(_settings: Settings):
        raise AssertionError("must not connect")

    with caplog.at_level(logging.INFO):
        result = await mailbox.purge_old_mail(settings, NOW, 365, factory=boom)

    assert result.skipped and result.error is None
    assert "not configured" in caplog.text


async def test_a_login_failure_is_reported_without_the_password(
    mail_settings: Settings, caplog: pytest.LogCaptureFixture
):
    def refuse(settings: Settings):
        raise OSError(f"login refused for {settings.email_password.get_secret_value()}")

    with caplog.at_level(logging.INFO):
        result = await mailbox.erase_mail_to(mail_settings, "ion@example.com", factory=refuse)

    assert result.error == "OSError" and result.moved == 0
    assert "app-password-123" not in caplog.text and "app-password-123" not in repr(result)
    assert "ion@example.com" not in caplog.text


# --- through the CLI -------------------------------------------------------------------


def install(monkeypatch: pytest.MonkeyPatch, settings: Settings, session: FakeSession) -> None:
    monkeypatch.setattr(cli, "get_settings", lambda: settings)
    monkeypatch.setattr(mailbox, "ImapLibSession", lambda _settings: session)


def cmd(*words: str):
    return cli.build_parser().parse_args(["appointments", *words])


async def test_cli_erase_by_phone_cleans_the_mailbox_only_with_include_mail(
    mongo_db: AsyncDatabase, mail_settings: Settings, monkeypatch: pytest.MonkeyPatch, capsys
):
    await seed(mongo_db)
    await make(mongo_db, customer_email="ion@example.com")
    session = FakeSession({1: headers(), 2: headers(to="other@example.com")})
    install(monkeypatch, mail_settings, session)

    plain = await cli._appointments(mongo_db, cmd("erase", "--phone", "0700 000 101", "--dry-run"))
    assert "addresses on the matched appointments: 1" in plain
    assert "not cleaned" in plain and session.moves == []

    flags = ["erase", "--phone", "0700 000 101", "--include-mail"]
    dry = await cli._appointments(mongo_db, cmd(*flags, "--dry-run"))
    assert "mailbox: 1 email(s) would be moved" in dry and session.moves == []

    out = await cli._appointments(mongo_db, cmd(*flags))

    assert "mailbox: 1 email(s) moved to the trash" in out
    assert session.moves == [([1], "[Gmail]/Kuka")]
    assert "ion@example.com" not in out + capsys.readouterr().out


async def test_cli_purge_reports_counts_and_dry_run_moves_nothing(
    mongo_db: AsyncDatabase, mail_settings: Settings, monkeypatch: pytest.MonkeyPatch
):
    session = FakeSession({1: headers(), 2: headers()})
    install(monkeypatch, mail_settings, session)

    dry = await cli._appointments(mongo_db, cmd("purge", "--dry-run"))
    assert dry == "0\nmailbox: 2 email(s) would be moved to the trash" and session.moves == []

    out = await cli._appointments(mongo_db, cmd("purge"))
    assert out == "anonymized 0\nmailbox: 2 email(s) moved to the trash"


async def test_cli_purge_without_email_config_still_purges(
    mongo_db: AsyncDatabase, settings: Settings, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr(cli, "get_settings", lambda: settings)

    out = await cli._appointments(mongo_db, cmd("purge"))

    assert out.startswith("anonymized 0\n") and "skipped" in out


async def test_cli_purge_fails_after_the_database_work_when_the_mailbox_fails(
    mongo_db: AsyncDatabase,
    mail_settings: Settings,
    monkeypatch: pytest.MonkeyPatch,
    capsys,
):
    def refuse(_settings: Settings):
        raise OSError("app-password-123")

    monkeypatch.setattr(cli, "get_settings", lambda: mail_settings)
    monkeypatch.setattr(mailbox, "ImapLibSession", refuse)

    with pytest.raises(cli.CliError) as info:
        await cli._appointments(mongo_db, cmd("purge"))

    shown = capsys.readouterr().out + str(info.value)
    assert "anonymized 0" in shown and "FAILED (OSError)" in shown
    assert "app-password-123" not in shown


# --- the imaplib adapter, against a recording connection ---------------------------------


class FakeConn:
    def __init__(self, capabilities: str, fail_on: int | None = None) -> None:
        self.capabilities = ("IMAP4REV1",)  # what imaplib read before login
        self._advertised = capabilities
        self.fail_on = fail_on
        self.calls: list[tuple] = []

    def capability(self):
        return "OK", [self._advertised.encode()]

    def uid(self, *args: str):
        self.calls.append(args)
        if self.fail_on is not None and len(self.calls) == self.fail_on:
            return "NO", [b"nope"]
        if args[0] == "SEARCH":
            return "OK", [b"3 7"]
        return "OK", [None]

    def select(self, name: str):
        self.calls.append(("SELECT", name))
        return "OK", [b"2"]

    def expunge(self):  # must never be used: it would purge every \\Deleted mail
        raise AssertionError("plain EXPUNGE")


def adapter(
    capabilities: str, fail_on: int | None = None
) -> tuple[mailbox.ImapLibSession, FakeConn]:
    session = mailbox.ImapLibSession.__new__(mailbox.ImapLibSession)
    conn = FakeConn(capabilities, fail_on)
    session._conn = conn  # type: ignore[attr-defined]
    session._deadline = clock.monotonic() + 60
    session._refresh_capabilities()
    return session, conn


def test_capabilities_are_read_again_after_login():
    session, _ = adapter("IMAP4rev1 move UIDPLUS")

    assert session._caps == {"IMAP4REV1", "MOVE", "UIDPLUS"}


def test_adapter_quotes_names_and_searches_with_plain_ascii_criteria():
    session, conn = adapter("IMAP4rev1 MOVE")

    session.select('[Gmail]/Sent "Mail"')
    found = session.search(Search(sender=SHOP, before=date(2026, 3, 5), to="ion@example.com"))

    assert found == [3, 7]
    assert conn.calls[0] == ("SELECT", '"[Gmail]/Sent \\"Mail\\""')
    assert conn.calls[1] == (
        "SEARCH", "FROM", f'"{SHOP}"', "BEFORE", "05-Mar-2026", "TO", '"ion@example.com"'
    )  # fmt: skip


def test_adapter_prefers_move():
    session, conn = adapter("IMAP4rev1 MOVE UIDPLUS")

    session.move([3, 7], "[Gmail]/Bin")

    assert conn.calls == [("MOVE", "3,7", '"[Gmail]/Bin"')]


def test_adapter_without_move_expunges_only_its_own_uids():
    session, conn = adapter("IMAP4rev1 UIDPLUS")

    session.move([3, 7], "[Gmail]/Bin")

    assert conn.calls == [
        ("COPY", "3,7", '"[Gmail]/Bin"'),
        ("STORE", "3,7", "+FLAGS.SILENT", r"(\Deleted)"),
        ("EXPUNGE", "3,7"),
    ]


def test_adapter_refuses_a_server_with_neither_move_nor_uidplus():
    session, conn = adapter("IMAP4rev1")

    with pytest.raises(mailbox.UnsupportedServerError):
        session.move([3, 7], "[Gmail]/Bin")

    assert conn.calls == []  # nothing was copied


def test_a_failing_later_batch_keeps_the_count_of_the_earlier_ones(monkeypatch):
    monkeypatch.setattr(mailbox, "BATCH", 2)
    session, _ = adapter("IMAP4rev1 MOVE", fail_on=3)

    with pytest.raises(mailbox.MoveError) as info:
        session.move([1, 2, 3, 4, 5, 6], "Bin")

    assert info.value.moved == 4 and info.value.cause == "error"


async def test_partial_progress_is_reported_with_the_error(mail_settings: Settings):
    class Stops(FakeSession):
        def move(self, uids: list[int], destination: str) -> None:
            raise mailbox.MoveError(1, "error")

    session = Stops({1: headers(), 2: headers()})

    result = await mailbox.erase_mail_to(
        mail_settings, "ion@example.com", factory=run_with(session)
    )

    assert result == MailboxResult(found=2, moved=1, error="error")


async def test_a_trickling_server_cannot_hang_the_cleanup(
    mail_settings: Settings, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr(mailbox, "OVERALL_TIMEOUT_SECONDS", 0.2)

    def slow(_settings: Settings):
        clock.sleep(1)
        raise OSError

    result = await mailbox.purge_old_mail(mail_settings, NOW, 365, factory=slow)

    assert result.error == "TimeoutError"


def test_only_plain_addresses_go_into_the_search():
    assert mailbox._SAFE_CRITERION.fullmatch("ion@example.com")
    assert not mailbox._SAFE_CRITERION.fullmatch('ion"@example.com')
    assert not mailbox._SAFE_CRITERION.fullmatch("ion@example.com\n")
