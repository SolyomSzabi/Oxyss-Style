from dataclasses import dataclass
from typing import Annotated, Any

from pydantic import BaseModel, ConfigDict, Field, SecretStr, field_validator

from app.models.common import Slug

# bcrypt only looks at the first 72 bytes (and bcrypt 5 raises above that).
MAX_PASSWORD_BYTES = 72
# Length is the only rule: behind every password are the contact details of all customers.
# Checked when a password is set, so accounts from before the rule can still sign in.
MIN_PASSWORD_LENGTH = 12

USERNAME_PATTERN = r"^[a-z0-9._-]{3,32}$"


def check_password(password: str) -> str:
    """Raises ValueError unless this may be set as a new password."""
    if len(password) < MIN_PASSWORD_LENGTH:
        raise ValueError(f"password must be at least {MIN_PASSWORD_LENGTH} characters")
    if len(password.encode()) > MAX_PASSWORD_BYTES:
        raise ValueError(f"password must be at most {MAX_PASSWORD_BYTES} bytes (UTF-8)")
    return password


def _lower(value: Any) -> Any:
    return value.strip().lower() if isinstance(value, str) else value


@dataclass(frozen=True)
class AuthAccount:
    """The logged-in staff member as the server knows them. Internal: never returned."""

    id: str
    username: str
    barber_id: str
    is_admin: bool
    token_version: int

    @property
    def acting_barber_id(self) -> str | None:
        """What services expect: None for admins (may change anything), else own barber."""
        return None if self.is_admin else self.barber_id

    def can_manage(self, barber_id: str) -> bool:
        return self.is_admin or barber_id == self.barber_id


class LoginRequest(BaseModel):
    """No pattern on the username on purpose: a malformed one must give 401, not 422.
    The password is not trimmed."""

    model_config = ConfigDict(extra="forbid")

    username: Annotated[str, Field(min_length=1, max_length=64)]
    password: Annotated[str, Field(min_length=1, max_length=128)]

    @field_validator("username", mode="before")
    @classmethod
    def _username(cls, value: Any) -> Any:
        return _lower(value)


class AccountMe(BaseModel):
    username: str
    barber_id: str
    barber_name: str | None
    is_admin: bool


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"  # noqa: S105  (the OAuth token type, not a secret)
    expires_in: int
    account: AccountMe


class AccountCreate(BaseModel):
    """Input of the account CLI. Accounts are never created over HTTP."""

    model_config = ConfigDict(extra="forbid")

    username: Annotated[str, Field(pattern=USERNAME_PATTERN)]
    barber_id: Slug
    is_admin: bool = False
    password: SecretStr

    @field_validator("username", mode="before")
    @classmethod
    def _username(cls, value: Any) -> Any:
        return _lower(value)

    @field_validator("password")
    @classmethod
    def _password(cls, value: SecretStr) -> SecretStr:
        check_password(value.get_secret_value())
        return value
