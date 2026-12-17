"""The `accounts` CLI group. Passwords come from stdin or getpass, never from argv."""

import argparse
import io

import pytest
from pymongo.asynchronous.database import AsyncDatabase

from app import cli
from app.config import Settings
from app.models.barbers import BarberCreate
from app.services import accounts
from app.services import barbers as barber_service
from tests.staff_support import PASSWORD


class FakeClient:
    """Stands in for AsyncMongoClient so run() uses the throwaway test database."""

    def __init__(self, db: AsyncDatabase) -> None:
        self.db = db

    def __getitem__(self, name: str) -> AsyncDatabase:
        return self.db

    async def close(self) -> None:
        return None


@pytest.fixture
async def run_cli(mongo_db: AsyncDatabase, settings: Settings, monkeypatch: pytest.MonkeyPatch):
    await barber_service.create_barber(mongo_db, BarberCreate(id="amy", name="Amy"))
    await barber_service.create_barber(mongo_db, BarberCreate(id="bob", name="Bob"))
    monkeypatch.setattr(cli, "get_settings", lambda: settings)
    monkeypatch.setattr(cli, "create_client", lambda _settings: FakeClient(mongo_db))

    async def run(*argv: str, stdin: str = "") -> int:
        monkeypatch.setattr("sys.stdin", io.StringIO(stdin))
        return await cli.run(cli.build_parser().parse_args(argv))

    return run


async def create(run_cli, username: str, barber: str, stdin: str, admin: bool = False) -> int:
    args = ["accounts", "create", username, "--barber", barber, "--password-stdin"]
    return await run_cli(*args, *(["--admin"] if admin else []), stdin=stdin)


async def test_create_reads_the_password_from_stdin(run_cli, mongo_db, capsys):
    code = await create(run_cli, "Amy", "amy", f"{PASSWORD}\n")

    assert code == 0
    doc = await mongo_db.barber_accounts.find_one({"username": "amy"})
    assert doc["barber_id"] == "amy" and doc["is_admin"] is False and doc["active"] is True
    assert await accounts.verify_password(PASSWORD, doc["password_hash"])
    out = capsys.readouterr().out
    assert "created amy" in out and PASSWORD not in out and doc["password_hash"] not in out


async def test_create_admin(run_cli, mongo_db):
    code = await create(run_cli, "boss", "bob", f"{PASSWORD}\n", admin=True)
    assert code == 0
    assert (await mongo_db.barber_accounts.find_one({"username": "boss"}))["is_admin"] is True


async def test_create_asks_twice_with_getpass_and_refuses_a_mismatch(
    run_cli, mongo_db, monkeypatch, capsys
):
    answers = iter(["first", "second"])
    monkeypatch.setattr("getpass.getpass", lambda prompt="": next(answers))

    code = await run_cli("accounts", "create", "amy", "--barber", "amy")

    assert code == 1
    assert "do not match" in capsys.readouterr().err
    assert await mongo_db.barber_accounts.count_documents({}) == 0

    answers = iter(["the same one", "the same one"])
    assert await run_cli("accounts", "create", "amy", "--barber", "amy") == 0
    assert await mongo_db.barber_accounts.count_documents({}) == 1


def test_the_parser_has_no_password_option():
    parser = cli.build_parser()
    for command in (["create", "amy", "--barber", "amy"], ["reset-password", "amy"]):
        with pytest.raises(SystemExit):
            parser.parse_args(["accounts", *command, "--password", "hunter2"])

    # an abbreviation of --password-stdin must not be accepted as "--password"
    with pytest.raises(SystemExit):
        parser.parse_args(["accounts", "reset-password", "amy", "--password"])

    def option_strings(p: argparse.ArgumentParser) -> set[str]:
        found = {s for action in p._actions for s in action.option_strings}
        for action in p._actions:
            if isinstance(action, argparse._SubParsersAction):
                for sub in action.choices.values():
                    found |= option_strings(sub)
        return found

    assert "--password" not in option_strings(parser)
    assert "--password-stdin" in option_strings(parser)


async def test_duplicate_username_exits_1(run_cli, mongo_db, capsys):
    args = ("accounts", "create", "amy", "--barber", "amy", "--password-stdin")
    assert await run_cli(*args, stdin=f"{PASSWORD}\n") == 0

    code = await create(run_cli, "amy", "bob", f"{PASSWORD}\n")

    assert code == 1
    assert "already exists" in capsys.readouterr().err
    assert await mongo_db.barber_accounts.count_documents({}) == 1


async def test_second_account_for_a_barber_is_refused(run_cli, capsys):
    assert await create(run_cli, "amy", "amy", f"{PASSWORD}\n") == 0
    code = await create(run_cli, "amy2", "amy", f"{PASSWORD}\n")
    assert code == 1 and "already exists" in capsys.readouterr().err


async def test_account_for_an_unknown_barber_is_refused(run_cli, mongo_db, capsys):
    code = await create(run_cli, "ghost", "nobody", f"{PASSWORD}\n")

    assert code == 1 and "nobody" in capsys.readouterr().err
    assert await mongo_db.barber_accounts.count_documents({}) == 0


@pytest.mark.parametrize(
    "stdin",
    ["\n", "", "x" * 11 + "\n", "x" * 73 + "\n", "é" * 37 + "\n"],
    ids=["empty", "eof", "too-short", "73-bytes", "74-bytes"],
)
async def test_unusable_passwords_are_refused(run_cli, mongo_db, capsys, stdin):
    code = await create(run_cli, "amy", "amy", stdin)

    assert code == 1
    assert await mongo_db.barber_accounts.count_documents({}) == 0
    assert "password" in capsys.readouterr().err


async def test_bad_username_is_refused(run_cli, capsys):
    code = await create(run_cli, "no good!", "amy", f"{PASSWORD}\n")
    assert code == 1 and "username" in capsys.readouterr().err


async def test_reset_password_bumps_token_version(run_cli, mongo_db):
    await create(run_cli, "amy", "amy", "the old password\n")
    before = await mongo_db.barber_accounts.find_one({"username": "amy"})

    code = await run_cli(
        "accounts", "reset-password", "AMY", "--password-stdin", stdin="the new password\n"
    )

    assert code == 0
    after = await mongo_db.barber_accounts.find_one({"username": "amy"})
    assert after["token_version"] == before["token_version"] + 1
    assert after["password_changed_at"] >= before["password_changed_at"]
    assert not await accounts.verify_password("the old password", after["password_hash"])
    assert await accounts.verify_password("the new password", after["password_hash"])


async def test_reset_for_an_unknown_user_exits_1(run_cli, capsys):
    code = await run_cli(
        "accounts", "reset-password", "nobody", "--password-stdin", stdin=f"{PASSWORD}\n"
    )
    assert code == 1 and "nobody" in capsys.readouterr().err


async def test_deactivate_activate_and_list(run_cli, mongo_db, capsys):
    await create(run_cli, "amy", "amy", f"{PASSWORD}\n")
    await create(run_cli, "bob", "bob", f"{PASSWORD}\n", admin=True)

    assert await run_cli("accounts", "deactivate", "amy") == 0
    doc = await mongo_db.barber_accounts.find_one({"username": "amy"})
    assert doc["active"] is False and doc["token_version"] == 1
    assert await run_cli("accounts", "activate", "amy") == 0
    assert (await mongo_db.barber_accounts.find_one({"username": "amy"}))["active"] is True
    assert await run_cli("accounts", "deactivate", "nobody") == 1

    capsys.readouterr()
    assert await run_cli("accounts", "list") == 0
    out = capsys.readouterr().out
    assert out.splitlines() == ["amy\tamy\tbarber\tactive", "bob\tbob\tadmin\tactive"]
    assert "$2b$" not in out and "hash" not in out


async def test_the_typed_password_is_never_printed(run_cli, capsys):
    secret = "S3cretPassw0rd-" + "x" * 66  # 80 bytes

    assert await create(run_cli, "amy", "amy", secret + "\n") == 1
    # even when something else about the input is invalid
    assert await create(run_cli, "no good!", "amy", secret + "\n") == 1
    assert await run_cli("accounts", "reset-password", "amy", "--password-stdin", stdin=secret) == 1

    captured = capsys.readouterr()
    assert "S3cretPassw0rd" not in captured.err + captured.out
    assert "password must be at most 72 bytes" in captured.err


async def test_validation_errors_do_not_echo_input(run_cli, capsys):
    assert await create(run_cli, "bad name!!", "amy", f"{PASSWORD}\n") == 1
    err = capsys.readouterr().err
    assert "username" in err and "bad name!!" not in err
