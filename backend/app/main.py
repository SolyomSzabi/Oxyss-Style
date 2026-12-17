import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.config import Settings, get_settings
from app.db import create_client, ensure_indexes
from app.hardening import SECURITY_HEADERS, BodyLimit
from app.observability import REQUEST_ID_HEADER, configure_logging, install_request_logging
from app.ratelimit import limiter
from app.routers import (
    appointments,
    auth,
    availability,
    barbers,
    health,
    reviews,
    services,
    staff_appointments,
    staff_blocklist,
    staff_catalog,
    staff_schedule,
)
from app.services import accounts
from app.services.notifications import Mailer, NullMailer, SmtpMailer
from app.services.reviews import GoogleReviews, ReviewsSource


async def _validation_error_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    """422 without FastAPI's default `input`/`ctx`, which echo submitted personal data."""
    errors = [{"loc": err["loc"], "msg": err["msg"], "type": err["type"]} for err in exc.errors()]
    return JSONResponse(status_code=422, content={"detail": errors})


def create_app(
    settings: Settings | None = None,
    *,
    connect_db: bool = True,
    mailer: Mailer | None = None,
    reviews_source: ReviewsSource | None = None,
) -> FastAPI:
    settings = settings or get_settings()
    configure_logging()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        await asyncio.to_thread(accounts.warm_up)  # first login must not pay for it
        if not connect_db:
            yield
            return
        client = create_client(settings)
        app.state.db = client[settings.db_name]
        await ensure_indexes(app.state.db)
        try:
            yield
        finally:
            await client.close()

    docs = settings.expose_api_docs
    app = FastAPI(
        title="Oxyss API",
        lifespan=lifespan,
        docs_url="/docs" if docs else None,
        redoc_url="/redoc" if docs else None,
        openapi_url="/openapi.json" if docs else None,
    )
    app.state.settings = settings
    app.state.mailer = mailer or (SmtpMailer(settings) if settings.email_enabled else NullMailer())
    app.state.reviews = reviews_source or (
        GoogleReviews(settings) if settings.google_reviews_enabled else None
    )
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
    app.add_exception_handler(RequestValidationError, _validation_error_handler)

    # Innermost, so an unexpected error still gets the cache and CORS headers below.
    install_request_logging(app)

    @app.middleware("http")
    async def add_headers(request: Request, call_next):
        """Security headers on everything, except the CSP on the docs pages, which load scripts.
        Staff and auth responses hold personal data or tokens: never cache them, whatever
        the status (403, 404, 409, 204, 429 included)."""
        response = await call_next(request)
        for name, value in SECURITY_HEADERS.items():
            if not (docs and name == "Content-Security-Policy"):
                response.headers[name] = value
        if request.url.path.startswith(("/api/staff", "/api/auth")):
            response.headers["Cache-Control"] = "no-store"
        return response

    app.add_middleware(BodyLimit)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
        expose_headers=[REQUEST_ID_HEADER],
    )

    app.include_router(health.router, prefix="/api")
    app.include_router(barbers.router, prefix="/api")
    app.include_router(services.router, prefix="/api")
    app.include_router(availability.router, prefix="/api")
    app.include_router(appointments.router, prefix="/api")
    app.include_router(reviews.router, prefix="/api")
    app.include_router(auth.router, prefix="/api")
    app.include_router(staff_appointments.router, prefix="/api")
    app.include_router(staff_catalog.router, prefix="/api")
    app.include_router(staff_schedule.router, prefix="/api")
    app.include_router(staff_blocklist.router, prefix="/api")
    return app
