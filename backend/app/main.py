from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import Settings, get_settings
from app.db import create_client, ensure_indexes
from app.routers import availability, barbers, health, services


def create_app(settings: Settings | None = None, *, connect_db: bool = True) -> FastAPI:
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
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

    app = FastAPI(title="Oxyss API", lifespan=lifespan)
    app.state.settings = settings

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )

    app.include_router(health.router, prefix="/api")
    app.include_router(barbers.router, prefix="/api")
    app.include_router(services.router, prefix="/api")
    app.include_router(availability.router, prefix="/api")
    return app
