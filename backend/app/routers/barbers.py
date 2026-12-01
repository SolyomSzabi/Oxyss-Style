from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path
from pymongo.asynchronous.database import AsyncDatabase

from app.db import get_db
from app.models.barbers import BarberPublic
from app.models.common import SLUG_PATTERN
from app.services import barbers as barber_service

router = APIRouter(prefix="/barbers", tags=["barbers"])

Db = Annotated[AsyncDatabase, Depends(get_db)]


@router.get("", response_model=list[BarberPublic])
async def list_barbers(db: Db) -> list[BarberPublic]:
    docs = await barber_service.list_active_barbers(db)
    return [BarberPublic.from_doc(doc) for doc in docs]


@router.get("/{barber_id}", response_model=BarberPublic)
async def get_barber(barber_id: Annotated[str, Path(pattern=SLUG_PATTERN)], db: Db) -> BarberPublic:
    doc = await barber_service.get_barber(db, barber_id)
    if doc is None:
        raise HTTPException(status_code=404, detail="Barber not found")
    return BarberPublic.from_doc(doc)
