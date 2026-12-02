"""Access tokens: HS256 JWTs signed with JWT_SECRET."""

from datetime import datetime, timedelta
from typing import Any

import jwt

from app.config import Settings
from app.models.auth import AuthAccount

ALGORITHM = "HS256"
ISSUER = "oxyss-api"
LEEWAY_SECONDS = 30


def create_access_token(account: AuthAccount, settings: Settings, now: datetime) -> str:
    """Claims are informational for the client; the server re-reads rights from the
    database on every request (sub + ver are what matter)."""
    claims = {
        "sub": account.id,
        "bid": account.barber_id,
        "adm": account.is_admin,
        "ver": account.token_version,
        "iat": now,
        "exp": now + timedelta(minutes=settings.jwt_expire_minutes),
        "iss": ISSUER,
    }
    return jwt.encode(claims, settings.jwt_secret.get_secret_value(), algorithm=ALGORITHM)


def decode_access_token(token: str, settings: Settings) -> dict[str, Any]:
    """The claims of a valid token. Raises jwt.InvalidTokenError for anything else."""
    claims = jwt.decode(
        token,
        settings.jwt_secret.get_secret_value(),
        algorithms=[ALGORITHM],
        issuer=ISSUER,
        options={"require": ["exp", "iat", "sub", "ver", "iss"]},
        leeway=LEEWAY_SECONDS,
    )
    if not isinstance(claims["sub"], str) or type(claims["ver"]) is not int:
        raise jwt.InvalidTokenError("bad claim types")
    return claims
