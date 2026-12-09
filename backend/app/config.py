from functools import lru_cache
from typing import Annotated

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings, read from environment variables (and `.env` locally).

    Required values have no defaults, so the app fails on startup when one is missing.
    """

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    mongo_url: SecretStr
    db_name: str
    jwt_secret: SecretStr = Field(min_length=32)
    jwt_expire_minutes: int = Field(default=15 * 60, gt=0, le=24 * 60)
    cors_origins: Annotated[list[str], NoDecode]

    email_host: str = "smtp.gmail.com"
    email_port: int = 587
    email_username: str | None = None
    email_password: SecretStr | None = None
    email_from: str | None = None
    # IMAP access to the same Gmail account (same username and password), used only to move
    # the app's sent emails to the trash when customer data is purged or erased.
    email_imap_host: str = "imap.gmail.com"
    email_imap_port: int = Field(default=993, gt=0, lt=65536)
    # Shown in confirmation emails so customers can call to change a booking.
    shop_phone: str | None = None
    # Daily caps on customer emails (shop-local day), kept in MongoDB; see email_quota.py.
    email_daily_limit: int = Field(default=500, gt=0, le=10_000)
    email_per_address_daily_limit: int = Field(default=10, gt=0, le=100)
    # Part of the daily total kept for emails staff cause (manual bookings, move notices):
    # public booking confirmations may only use the daily limit minus this.
    email_staff_reserve: int = Field(default=100, ge=0, le=10_000)
    # Contact details of finished appointments are erased after this many days (GDPR).
    customer_data_retention_days: int = Field(default=365, ge=30)

    # True only on Fly.io, where Fly's proxy sets the Fly-Client-IP header itself.
    behind_fly_proxy: bool = False
    # /docs, /redoc and /openapi.json map the whole staff API; off unless asked for.
    expose_api_docs: bool = False

    google_api_key: SecretStr | None = None
    google_place_id: str | None = None

    # The old site's database, read only by `python -m app.cli legacy import`. Set it just
    # for the import (a temporary, read-only Atlas user) and unset it afterwards.
    legacy_mongo_url: SecretStr | None = None
    legacy_db_name: str = "oxys_barbershop"

    @field_validator("cors_origins", mode="before")
    @classmethod
    def split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            value = [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @model_validator(mode="after")
    def reserve_below_limit(self) -> "Settings":
        if self.email_staff_reserve >= self.email_daily_limit:
            raise ValueError("EMAIL_STAFF_RESERVE must be below EMAIL_DAILY_LIMIT")
        return self

    @field_validator("email_from", "email_username")
    @classmethod
    def reject_header_injection(cls, value: str | None) -> str | None:
        if value is not None and any(c in value for c in '\r\n"'):
            raise ValueError("must not contain line breaks or double quotes")
        return value

    @field_validator("cors_origins")
    @classmethod
    def reject_wildcard(cls, origins: list[str]) -> list[str]:
        if not origins:
            raise ValueError("CORS_ORIGINS must list at least one origin")
        if "*" in origins:
            raise ValueError("CORS_ORIGINS must not contain '*'")
        return origins

    @property
    def email_enabled(self) -> bool:
        return bool(self.email_username and self.email_password and self.email_from)

    @property
    def google_reviews_enabled(self) -> bool:
        return bool(self.google_api_key and self.google_place_id)


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]  # values come from the environment
