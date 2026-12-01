import pytest
from pydantic import ValidationError

from app.config import Settings

VALID = {
    "mongo_url": "mongodb://localhost:27017",
    "db_name": "oxyss_test",
    "jwt_secret": "x" * 32,
    "cors_origins": "http://localhost:5173",
}


def make(**overrides: object) -> Settings:
    return Settings(**{**VALID, **overrides}, _env_file=None)


def test_comma_separated_origins_are_split() -> None:
    settings = make(cors_origins="https://a.example, https://b.example")

    assert settings.cors_origins == ["https://a.example", "https://b.example"]


def test_wildcard_origin_is_rejected() -> None:
    with pytest.raises(ValidationError):
        make(cors_origins="*")


def test_short_jwt_secret_is_rejected() -> None:
    with pytest.raises(ValidationError):
        make(jwt_secret="too-short")


def test_missing_required_setting_fails(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("JWT_SECRET", raising=False)
    values = {k: v for k, v in VALID.items() if k != "jwt_secret"}

    with pytest.raises(ValidationError):
        Settings(**values, _env_file=None)
