"""Admin only: phone numbers and email addresses that may not book online."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Response
from pymongo.asynchronous.database import AsyncDatabase

from app.db import get_db
from app.deps import CurrentAccount, require_admin
from app.models.blocklist import BlockedContact, BlockedContactCreate
from app.services import blocklist
from app.services.clock import utcnow

router = APIRouter(
    prefix="/staff/blocked-contacts", tags=["staff"], dependencies=[Depends(require_admin)]
)

Db = Annotated[AsyncDatabase, Depends(get_db)]
BlockedId = Annotated[str, Path(pattern=r"^[0-9a-f]{24}$")]


@router.get("", response_model=list[BlockedContact])
async def list_blocked(db: Db) -> list[BlockedContact]:
    return [BlockedContact.from_doc(doc) for doc in await blocklist.list_blocked(db)]


@router.post("", response_model=BlockedContact, status_code=201)
async def block(data: BlockedContactCreate, account: CurrentAccount, db: Db) -> BlockedContact:
    try:
        doc = await blocklist.block(db, data, utcnow(), account.username)
    except blocklist.AlreadyBlockedError as exc:
        raise HTTPException(status_code=409, detail="Already blocked") from exc
    return BlockedContact.from_doc(doc)


@router.delete("/{blocked_id}", status_code=204)
async def unblock(blocked_id: BlockedId, db: Db) -> Response:
    if not await blocklist.unblock(db, blocked_id):
        raise HTTPException(status_code=404, detail="Not found")
    return Response(status_code=204)
