from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path
from pymongo.asynchronous.database import AsyncDatabase

from app.db import get_db
from app.models.common import SLUG_PATTERN
from app.models.services import ServicePublic
from app.services import barbers as barber_service
from app.services import catalog

router = APIRouter(tags=["services"])

Db = Annotated[AsyncDatabase, Depends(get_db)]


@router.get("/services", response_model=list[ServicePublic])
async def list_services(db: Db) -> list[ServicePublic]:
    """All active services with their base price."""
    return [ServicePublic.from_doc(doc) for doc in await catalog.list_active_services(db)]


@router.get("/barbers/{barber_id}/services", response_model=list[ServicePublic])
async def list_barber_services(
    barber_id: Annotated[str, Path(pattern=SLUG_PATTERN)], db: Db
) -> list[ServicePublic]:
    """Services a barber offers, with that barber's price and duration."""
    if await barber_service.get_barber(db, barber_id) is None:
        raise HTTPException(status_code=404, detail="Barber not found")
    offers = await catalog.list_barber_offers(db, barber_id)
    return [
        ServicePublic.from_doc(
            o.service, price_minor=o.price_minor, duration_minutes=o.duration_minutes
        )
        for o in offers
    ]
