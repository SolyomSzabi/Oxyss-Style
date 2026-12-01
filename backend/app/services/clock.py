from datetime import UTC, datetime


def utcnow() -> datetime:
    """UTC now truncated to milliseconds, the precision MongoDB stores."""
    now = datetime.now(UTC)
    return now.replace(microsecond=now.microsecond // 1000 * 1000)
