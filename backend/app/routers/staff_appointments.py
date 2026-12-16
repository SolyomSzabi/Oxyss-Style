from datetime import date
from typing import Annotated, Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Path, Query, Request
from pymongo.asynchronous.database import AsyncDatabase

from app.config import Settings
from app.db import get_db
from app.deps import CurrentAccount, current_account
from app.models.appointments import (
    AppointmentBarber,
    AppointmentMove,
    AppointmentUpdate,
    BarberBookingCreate,
    CustomerSuggestion,
    Source,
    Status,
    check_near_date,
)
from app.models.common import SLUG_PATTERN
from app.ratelimit import limiter
from app.routers.appointments import MailerDep
from app.services import appointments, customer_search
from app.services.availability import OfferNotFoundError
from app.services.clock import utcnow
from app.services.notifications import send_booking_change, send_booking_confirmation
from app.services.schedule import day_bounds, shop_today
from app.services.standing import standings

router = APIRouter(prefix="/staff", tags=["staff"], dependencies=[Depends(current_account)])

MAX_RANGE_DAYS = 62
# Per logged-in account, so one compromised or buggy login cannot fill the calendar.
MANUAL_BOOKING_RATE_LIMIT = "30/hour"
MOVE_RATE_LIMIT = "60/hour"  # per account; a busy day of drag and drop stays well below
# Typing a name asks once per pause; this only stops a script from paging through everyone.
CUSTOMER_SEARCH_RATE_LIMIT = "120/minute"

Db = Annotated[AsyncDatabase, Depends(get_db)]


def _near_or_422(*days: date) -> None:
    """Dates far from today would overflow datetime arithmetic further down (a 500)."""
    try:
        for day in days:
            check_near_date(day)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


async def _for_staff(db: AsyncDatabase, docs: list[dict[str, Any]]) -> list[AppointmentBarber]:
    return [
        AppointmentBarber.from_doc(doc, no_shows=standing.no_shows, blocked=standing.blocked)
        for doc, standing in zip(docs, await standings(db, docs), strict=True)
    ]


async def _complete_past_days(request: Request, db: AsyncDatabase) -> None:
    """Once per shop day and process, when staff first open the calendar: the machine sleeps
    at night, so there is no moment at which a timer in it could be trusted to fire."""
    now = utcnow()
    today = shop_today(now)
    if getattr(request.app.state, "past_days_completed_on", None) != today:
        await appointments.complete_past_days(db, now)
        request.app.state.past_days_completed_on = today


@router.get("/appointments", response_model=list[AppointmentBarber])
async def list_appointments(
    request: Request,
    db: Db,
    first: Annotated[date, Query(alias="from")],
    last: Annotated[date, Query(alias="to")],
    barber_id: Annotated[str | None, Query(pattern=SLUG_PATTERN)] = None,
    status: Status | None = None,
) -> list[AppointmentBarber]:
    """Appointments of all barbers (or one) with customer contacts; dates are shop-local
    and inclusive. Every barber may see all of them; changing is restricted."""
    if last < first or (last - first).days + 1 > MAX_RANGE_DAYS:
        raise HTTPException(
            status_code=422, detail=f"'to' must not be before 'from', at most {MAX_RANGE_DAYS} days"
        )
    _near_or_422(first, last)
    await _complete_past_days(request, db)
    start, end = day_bounds(first)[0], day_bounds(last)[1]
    docs = await appointments.list_appointments(db, barber_id, start, end, status)
    return await _for_staff(db, docs)


@router.patch("/appointments/{appointment_id}", response_model=AppointmentBarber)
async def update_appointment(
    appointment_id: Annotated[str, Path(max_length=24)],
    data: AppointmentUpdate,
    account: CurrentAccount,
    db: Db,
) -> AppointmentBarber:
    try:
        doc = await appointments.update_appointment(
            db, appointment_id, data, utcnow(), acting_barber_id=account.acting_barber_id
        )
    except appointments.AppointmentNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Appointment not found") from exc
    except appointments.NotAllowedError as exc:
        raise HTTPException(status_code=403, detail="Not your appointment") from exc
    except appointments.InvalidTransitionError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return (await _for_staff(db, [doc]))[0]


def _account_key(request: Request) -> str:
    return request.state.account_id  # set by current_account, which always runs first


@router.get("/customers", response_model=list[CustomerSuggestion])
@limiter.limit(CUSTOMER_SEARCH_RATE_LIMIT, key_func=_account_key)
async def find_customers(
    request: Request,
    db: Db,
    q: Annotated[str, Query(min_length=2, max_length=40)],
) -> list[CustomerSuggestion]:
    """Earlier customers matching a typed name or phone, to fill in a manual booking.
    Every barber sees all appointments with contacts, so the same goes for this."""
    if len(q.strip()) < 2:
        return []
    return [CustomerSuggestion(**row) for row in await customer_search.find_customers(db, q)]


@router.post("/appointments", response_model=AppointmentBarber, status_code=201)
@limiter.limit(MANUAL_BOOKING_RATE_LIMIT, key_func=_account_key)
async def create_appointment(
    request: Request,
    data: BarberBookingCreate,
    account: CurrentAccount,
    background: BackgroundTasks,
    db: Db,
    mailer: MailerDep,
) -> AppointmentBarber:
    """Manual booking (phone or walk-in). Barbers book for themselves, admins for anyone."""
    if not account.can_manage(data.barber_id):
        raise HTTPException(status_code=403, detail="You can only book for yourself")
    try:
        doc = await appointments.create_booking(
            db, data, utcnow(), source=Source.BARBER, created_by=account.id
        )
    except OfferNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Service not offered by this barber") from exc
    except (appointments.SlotUnavailableError, appointments.BookingBusyError) as exc:
        raise HTTPException(status_code=409, detail="This time slot is not available") from exc
    except appointments.DurationTooLongError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    settings: Settings = request.app.state.settings
    background.add_task(send_booking_confirmation, mailer, doc, settings, db)  # no-op without email
    return (await _for_staff(db, [doc]))[0]


@router.post("/appointments/{appointment_id}/move", response_model=AppointmentBarber)
@limiter.limit(MOVE_RATE_LIMIT, key_func=_account_key)
async def move_appointment(
    request: Request,
    appointment_id: Annotated[str, Path(max_length=24)],
    data: AppointmentMove,
    account: CurrentAccount,
    background: BackgroundTasks,
    db: Db,
    mailer: MailerDep,
) -> AppointmentBarber:
    """Move an upcoming appointment (drag and drop). Barbers move their own within their
    own column; admins may also move to a colleague who offers the service. The customer
    gets an email about the change when we have an address."""
    try:
        doc = await appointments.move_appointment(
            db,
            appointment_id,
            data,
            utcnow(),
            acting_barber_id=account.acting_barber_id,
            moved_by=account.id,
        )
    except appointments.AppointmentNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Appointment not found") from exc
    except appointments.NotAllowedError as exc:
        raise HTTPException(status_code=403, detail="Not your appointment") from exc
    except OfferNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Service not offered by this barber") from exc
    except appointments.MoveLimitError as exc:
        raise HTTPException(status_code=429, detail="move_limit_reached") from exc
    except appointments.InvalidTransitionError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except (appointments.SlotUnavailableError, appointments.BookingBusyError) as exc:
        raise HTTPException(status_code=409, detail="This time slot is not available") from exc

    settings: Settings = request.app.state.settings
    background.add_task(send_booking_change, mailer, doc, settings, db)  # no-op without email
    return (await _for_staff(db, [doc]))[0]
