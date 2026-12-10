"""What several command groups share."""

import argparse

LANGS = ("ro", "hu", "en")


class CliError(Exception):
    """A user-facing error: printed to stderr, exit code 1."""


def state(active: bool) -> str:
    return "active" if active else "inactive"


def add_localized(parser: argparse.ArgumentParser, field: str, *, required: bool) -> None:
    for lang in LANGS:
        parser.add_argument(f"--{field}-{lang}", required=required)


def localized(args: argparse.Namespace, field: str) -> dict[str, str] | None:
    """All three languages, none, or a CliError if only some were given."""
    values = {lang: getattr(args, f"{field}_{lang}") for lang in LANGS}
    given = [v for v in values.values() if v is not None]
    if not given:
        return None
    if len(given) != len(LANGS):
        raise CliError(f"give --{field}-ro, --{field}-hu and --{field}-en together")
    return values
