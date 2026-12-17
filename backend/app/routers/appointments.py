from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pymongo.asynchronous.database import AsyncDatabase

from app.config import Settings
from app.db import get_db
from app.models.appointments import AppointmentCreate, AppointmentPublic, Source
from app.ratelimit import limiter
from app.services import appointments, blocklist
from app.services.availability import OfferNotFoundError
from app.services.clock import utcnow
from app.services.notifications import Mailer, send_booking_confirmation

router = APIRouter(tags=["appointments"])

# Generous on purpose: one booking per service, families book several, and mobile
# carriers put many customers behind one IP. The daily cap keeps one address from filling
# the calendar: at this rate the bookable weeks would take it over a month.
BOOKING_RATE_LIMIT = "10/minute;40/day"


def get_mailer(request: Request) -> Mailer:
    return request.app.state.mailer


Db = Annotated[AsyncDatabase, Depends(get_db)]
MailerDep = Annotated[Mailer, Depends(get_mailer)]


@router.post("/appointments", response_model=AppointmentPublic, status_code=201)
@limiter.limit(BOOKING_RATE_LIMIT)
async def create_appointment(
    request: Request,
    data: AppointmentCreate,
    background: BackgroundTasks,
    db: Db,
    mailer: MailerDep,
) -> AppointmentPublic:
    """Book a slot. Price, duration and names are computed by the server."""
    if await blocklist.is_blocked(db, data.customer_phone, data.customer_email):
        # Says so plainly: the customer is told to call, rather than retrying other slots.
        raise HTTPException(status_code=403, detail="Online booking is not available")
    try:
        doc = await appointments.create_booking(db, data, utcnow(), source=Source.ONLINE)
    except OfferNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Service not offered by this barber") from exc
    except (appointments.SlotUnavailableError, appointments.BookingBusyError) as exc:
        raise HTTPException(status_code=409, detail="This time slot is not available") from exc

    settings: Settings = request.app.state.settings
    background.add_task(send_booking_confirmation, mailer, doc, settings, db)
    return AppointmentPublic.from_doc(doc)
