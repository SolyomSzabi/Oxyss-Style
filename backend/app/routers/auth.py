from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pymongo.asynchronous.database import AsyncDatabase

from app.config import Settings
from app.db import get_db
from app.deps import CurrentAccount
from app.models.auth import AccountMe, AuthAccount, LoginRequest, TokenResponse
from app.ratelimit import limiter, login_network
from app.security import create_access_token
from app.services import accounts, login_attempts
from app.services import barbers as barber_service
from app.services.clock import utcnow

router = APIRouter(prefix="/auth", tags=["auth"])

# Per IP, successful or not. A second, per-username limit counts failures only.
LOGIN_RATE_LIMIT = "5/minute;30/hour"

Db = Annotated[AsyncDatabase, Depends(get_db)]


async def _me(db: AsyncDatabase, account: AuthAccount) -> AccountMe:
    barber = await barber_service.get_barber(db, account.barber_id)
    return AccountMe(
        username=account.username,
        barber_id=account.barber_id,
        barber_name=barber["name"] if barber else None,
        is_admin=account.is_admin,
    )


@router.post("/login", response_model=TokenResponse)
@limiter.limit(LOGIN_RATE_LIMIT)
async def login(request: Request, data: LoginRequest, db: Db) -> TokenResponse:
    settings: Settings = request.app.state.settings
    now = utcnow()
    # Reserved before the password is checked (see services/login_attempts.py).
    reservation = await login_attempts.reserve_attempt(
        db, data.username, login_network(request), now
    )
    if reservation is None:
        raise HTTPException(
            status_code=429,
            detail="Too many failed attempts, try again later",
            headers={"Retry-After": str(int(login_attempts.FAILURE_WINDOW.total_seconds()))},
        )
    account = await accounts.authenticate(db, data.username, data.password)
    if account is not None and await barber_service.get_barber(db, account.barber_id) is None:
        account = None  # the barber was deactivated: the token would be useless anyway
    if account is None:
        raise HTTPException(
            status_code=401,
            detail="Invalid username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    await login_attempts.release_attempt(db, reservation)  # only failures count
    return TokenResponse(
        access_token=create_access_token(account, settings, now),
        expires_in=settings.jwt_expire_minutes * 60,
        account=await _me(db, account),
    )


@router.get("/me", response_model=AccountMe)
async def me(account: CurrentAccount, db: Db) -> AccountMe:
    return await _me(db, account)


@router.post("/logout", status_code=204)
async def logout(account: CurrentAccount, db: Db) -> Response:
    """Sign out everywhere: every token issued so far stops working."""
    await accounts.revoke_tokens(db, account.id)
    return Response(status_code=204)
