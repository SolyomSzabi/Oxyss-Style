import logging

from fastapi import APIRouter, HTTPException, Request
from pymongo.errors import PyMongoError

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/health", tags=["health"])


@router.get("")
async def health() -> dict[str, str]:
    """The process answers. Used by the host to decide whether to restart it."""
    return {"status": "ok"}


@router.get("/ready")
async def ready(request: Request) -> dict[str, str]:
    """The process can also reach its database. Used by the hourly uptime check."""
    try:
        await request.app.state.db.command("ping")
    except PyMongoError as exc:
        logger.error("database not reachable (%s)", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Database not reachable") from None
    return {"status": "ok"}
