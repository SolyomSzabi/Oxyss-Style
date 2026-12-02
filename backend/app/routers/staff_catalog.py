"""Offers (any barber, own or admin) and the admin-only barber and service management."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Response
from pymongo.asynchronous.database import AsyncDatabase

from app.db import get_db
from app.deps import CurrentAccount, current_account, require_admin
from app.models.barbers import BarberAdmin, BarberCreate, BarberUpdate
from app.models.common import SLUG_PATTERN, to_minor
from app.models.services import (
    OfferInput,
    OfferSet,
    ServiceAdmin,
    ServiceCreate,
    ServicePublic,
    ServiceUpdate,
)
from app.services import barbers as barber_service
from app.services import catalog

router = APIRouter(prefix="/staff", tags=["staff"], dependencies=[Depends(current_account)])

Db = Annotated[AsyncDatabase, Depends(get_db)]
BarberId = Annotated[str, Path(pattern=SLUG_PATTERN)]
ServiceId = Annotated[str, Path(pattern=SLUG_PATTERN)]
Admin = Depends(require_admin)


# --- offers: a barber's own services, prices and durations ---------------------------


@router.get("/barbers/{barber_id}/offers", response_model=list[ServicePublic])
async def list_offers(barber_id: BarberId, db: Db) -> list[ServicePublic]:
    if await barber_service.get_barber(db, barber_id, active_only=False) is None:
        raise HTTPException(status_code=404, detail="Barber not found")
    offers = await catalog.list_barber_offers(db, barber_id)
    return [
        ServicePublic.from_doc(
            o.service, price_minor=o.price_minor, duration_minutes=o.duration_minutes
        )
        for o in offers
    ]


@router.put("/barbers/{barber_id}/offers/{service_id}", response_model=ServicePublic)
async def set_offer(
    barber_id: BarberId,
    service_id: ServiceId,
    data: OfferInput,
    account: CurrentAccount,
    db: Db,
) -> ServicePublic:
    """Offer a service with the barber's own price and duration (unset = service default)."""
    if not account.can_manage(barber_id):
        raise HTTPException(status_code=403, detail="You can only change your own offers")
    try:
        await catalog.set_offer(
            db,
            OfferSet(
                barber_id=barber_id,
                service_id=service_id,
                price=data.price,
                duration_minutes=data.duration_minutes,
            ),
        )
    except catalog.UnknownBarberOrServiceError as exc:
        raise HTTPException(status_code=404, detail="Barber or service not found") from exc
    service = await catalog.get_service(db, service_id, active_only=False)
    assert service is not None  # set_offer checked it  # noqa: S101
    return ServicePublic.from_doc(
        service,
        price_minor=None if data.price is None else to_minor(data.price),
        duration_minutes=data.duration_minutes,
    )


@router.delete("/barbers/{barber_id}/offers/{service_id}", status_code=204)
async def remove_offer(
    barber_id: BarberId, service_id: ServiceId, account: CurrentAccount, db: Db
) -> Response:
    if not account.can_manage(barber_id):
        raise HTTPException(status_code=403, detail="You can only change your own offers")
    if not await catalog.remove_offer(db, barber_id, service_id):
        raise HTTPException(status_code=404, detail="Offer not found")
    return Response(status_code=204)


# --- barbers (admin) ----------------------------------------------------------------


@router.get("/barbers", response_model=list[BarberAdmin], dependencies=[Admin])
async def list_barbers(db: Db) -> list[BarberAdmin]:
    return [BarberAdmin.from_doc(doc) for doc in await barber_service.list_all_barbers(db)]


@router.get("/barbers/{barber_id}", response_model=BarberAdmin, dependencies=[Admin])
async def get_barber(barber_id: BarberId, db: Db) -> BarberAdmin:
    doc = await barber_service.get_barber(db, barber_id, active_only=False)
    if doc is None:
        raise HTTPException(status_code=404, detail="Barber not found")
    return BarberAdmin.from_doc(doc)


@router.post("/barbers", response_model=BarberAdmin, status_code=201, dependencies=[Admin])
async def create_barber(data: BarberCreate, db: Db) -> BarberAdmin:
    try:
        doc = await barber_service.create_barber(db, data)
    except barber_service.BarberAlreadyExistsError as exc:
        raise HTTPException(status_code=409, detail="A barber with this id exists") from exc
    return BarberAdmin.from_doc(doc)


@router.patch("/barbers/{barber_id}", response_model=BarberAdmin, dependencies=[Admin])
async def update_barber(
    barber_id: BarberId, data: BarberUpdate, account: CurrentAccount, db: Db
) -> BarberAdmin:
    """Deactivate with active=false; there is no delete. Admins cannot deactivate their own
    barber (that would lock them out of the admin panel)."""
    if data.active is False and barber_id == account.barber_id:
        raise HTTPException(status_code=409, detail="You cannot deactivate your own barber")
    doc = await barber_service.update_barber(db, barber_id, data)
    if doc is None:
        raise HTTPException(status_code=404, detail="Barber not found")
    return BarberAdmin.from_doc(doc)


# --- services (admin) ---------------------------------------------------------------


@router.get("/services", response_model=list[ServiceAdmin], dependencies=[Admin])
async def list_services(db: Db) -> list[ServiceAdmin]:
    return [ServiceAdmin.from_doc(doc) for doc in await catalog.list_all_services(db)]


@router.get("/services/{service_id}", response_model=ServiceAdmin, dependencies=[Admin])
async def get_service(service_id: ServiceId, db: Db) -> ServiceAdmin:
    doc = await catalog.get_service(db, service_id, active_only=False)
    if doc is None:
        raise HTTPException(status_code=404, detail="Service not found")
    return ServiceAdmin.from_doc(doc)


@router.post("/services", response_model=ServiceAdmin, status_code=201, dependencies=[Admin])
async def create_service(data: ServiceCreate, db: Db) -> ServiceAdmin:
    try:
        doc = await catalog.create_service(db, data)
    except catalog.ServiceAlreadyExistsError as exc:
        raise HTTPException(status_code=409, detail="A service with this id exists") from exc
    return ServiceAdmin.from_doc(doc)


@router.patch("/services/{service_id}", response_model=ServiceAdmin, dependencies=[Admin])
async def update_service(service_id: ServiceId, data: ServiceUpdate, db: Db) -> ServiceAdmin:
    doc = await catalog.update_service(db, service_id, data)
    if doc is None:
        raise HTTPException(status_code=404, detail="Service not found")
    return ServiceAdmin.from_doc(doc)
