"""Breaks and blocks. Barbers manage their own; shop-wide blocks are admin only."""

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response
from pymongo.asynchronous.database import AsyncDatabase

from app.db import get_db
from app.deps import CurrentAccount, current_account
from app.models.availability import BlockCreate, BlockOut, BreakCreate, BreakOut
from app.models.common import SLUG_PATTERN
from app.services import availability
from app.services.schedule import shop_today

router = APIRouter(prefix="/staff", tags=["staff"], dependencies=[Depends(current_account)])

Db = Annotated[AsyncDatabase, Depends(get_db)]
ItemId = Annotated[str, Path(max_length=24)]


@router.get("/breaks", response_model=list[BreakOut])
async def list_breaks(
    db: Db, barber_id: Annotated[str | None, Query(pattern=SLUG_PATTERN)] = None
) -> list[BreakOut]:
    """Upcoming breaks, of one barber or of everyone."""
    docs = await availability.list_breaks(db, barber_id, datetime.now(UTC))
    return [BreakOut.from_doc(doc) for doc in docs]


@router.post("/breaks", response_model=BreakOut, status_code=201)
async def create_break(data: BreakCreate, account: CurrentAccount, db: Db) -> BreakOut:
    """A break may overlap existing appointments (owner decision); they stay as they are."""
    if not account.can_manage(data.barber_id):
        raise HTTPException(status_code=403, detail="You can only change your own breaks")
    try:
        doc = await availability.create_break(db, data)
    except availability.OfferNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Barber not found") from exc
    return BreakOut.from_doc(doc)


@router.delete("/breaks/{break_id}", status_code=204)
async def delete_break(break_id: ItemId, account: CurrentAccount, db: Db) -> Response:
    # A colleague's break is "not found" for non-admins, not "forbidden".
    if not await availability.delete_break(db, break_id, barber_id=account.acting_barber_id):
        raise HTTPException(status_code=404, detail="Break not found")
    return Response(status_code=204)


@router.get("/blocks", response_model=list[BlockOut])
async def list_blocks(db: Db) -> list[BlockOut]:
    """Current and future blocks, shop-wide and per barber."""
    docs = await availability.list_blocks(db, shop_today(datetime.now(UTC)))
    return [BlockOut.from_doc(doc) for doc in docs]


@router.post("/blocks", response_model=BlockOut, status_code=201)
async def create_block(data: BlockCreate, account: CurrentAccount, db: Db) -> BlockOut:
    """Barbers block only themselves; shop-wide or service/category blocks are admin only."""
    if data.barber_id is None:
        if not account.is_admin:
            raise HTTPException(status_code=403, detail="Only an admin can block the whole shop")
    elif not account.can_manage(data.barber_id):
        raise HTTPException(status_code=403, detail="You can only block yourself")
    try:
        doc = await availability.create_block(db, data)
    except availability.OfferNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Barber or service not found") from exc
    return BlockOut.from_doc(doc)


@router.delete("/blocks/{block_id}", status_code=204)
async def delete_block(block_id: ItemId, account: CurrentAccount, db: Db) -> Response:
    if not await availability.delete_block(db, block_id, barber_id=account.acting_barber_id):
        raise HTTPException(status_code=404, detail="Block not found")
    return Response(status_code=204)
