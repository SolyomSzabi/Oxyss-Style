"""Logs a person can search when something breaks: one JSON object per line, and an id per
request that is also sent to the client, so a reported error leads to its log line.

Never logged: query strings, bodies, headers and addresses. They can hold personal data.
"""

import json
import logging
import time
import uuid
from datetime import UTC, datetime

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

logger = logging.getLogger("app.requests")

REQUEST_ID_HEADER = "X-Request-ID"
_EXTRA = ("request_id", "method", "path", "status", "ms")


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        line = {
            "time": datetime.fromtimestamp(record.created, UTC).isoformat(timespec="milliseconds"),
            "level": record.levelname.lower(),
            "logger": record.name,
            "message": record.getMessage(),
            **{key: getattr(record, key) for key in _EXTRA if hasattr(record, key)},
        }
        if record.exc_info:
            line["exception"] = self.formatException(record.exc_info)
        return json.dumps(line, ensure_ascii=False)


def configure_logging() -> None:
    """Send the app's own loggers to stderr as JSON. Safe to call more than once."""
    app_logger = logging.getLogger("app")
    app_logger.setLevel(logging.INFO)
    if not any(isinstance(h.formatter, JsonFormatter) for h in app_logger.handlers):
        handler = logging.StreamHandler()
        handler.setFormatter(JsonFormatter())
        app_logger.addHandler(handler)


def _path_template(request: Request) -> str:
    """/api/staff/appointments/{id} rather than the real id."""
    return getattr(request.scope.get("route"), "path", "unmatched")


def install_request_logging(app: FastAPI) -> None:
    @app.middleware("http")
    async def log_failures(request: Request, call_next):
        request_id = uuid.uuid4().hex[:12]
        started = time.perf_counter()

        def details(status: int) -> dict[str, object]:
            return {
                "request_id": request_id,
                "method": request.method,
                "path": _path_template(request),
                "status": status,
                "ms": round((time.perf_counter() - started) * 1000),
            }

        try:
            response = await call_next(request)
        except Exception:
            logger.exception("unhandled error", extra=details(500))
            response = JSONResponse(
                status_code=500,
                content={"detail": "Internal server error", "request_id": request_id},
            )
        else:
            if response.status_code >= 500:
                logger.error("request failed", extra=details(response.status_code))
        response.headers[REQUEST_ID_HEADER] = request_id
        return response
