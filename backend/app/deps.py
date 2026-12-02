"""Shared request dependencies: staff authentication and authorization."""

from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pymongo.asynchronous.database import AsyncDatabase

from app.db import get_db
from app.models.auth import AuthAccount
from app.security import decode_access_token
from app.services import accounts

_bearer = HTTPBearer(auto_error=False)

_UNAUTHENTICATED = {"WWW-Authenticate": "Bearer", "Cache-Control": "no-store"}


async def current_account(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    db: Annotated[AsyncDatabase, Depends(get_db)],
) -> AuthAccount:
    """The logged-in account, or 401. Every failure looks the same."""
    unauthenticated = HTTPException(
        status_code=401, detail="Not authenticated", headers=_UNAUTHENTICATED
    )
    if credentials is None:
        raise unauthenticated
    try:
        claims = decode_access_token(credentials.credentials, request.app.state.settings)
    except jwt.InvalidTokenError as exc:
        raise unauthenticated from exc
    account = await accounts.get_account_for_token(db, claims["sub"], claims["ver"])
    if account is None:
        raise unauthenticated
    request.state.account_id = account.id  # key for per-account rate limits
    return account


async def require_admin(account: Annotated[AuthAccount, Depends(current_account)]) -> AuthAccount:
    if not account.is_admin:
        raise HTTPException(status_code=403, detail="Admin only")
    return account


CurrentAccount = Annotated[AuthAccount, Depends(current_account)]
