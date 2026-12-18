"""One place for "now" and "today".

Timestamps are stored as timezone-aware UTC ISO strings so browsers convert
them correctly. Business dates (due dates, "overdue", "inactive for N days")
use the configured business time zone, not the server clock, which in a
container is usually UTC.
"""

from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo

from .config import SETTINGS

BUSINESS_TZ = ZoneInfo(SETTINGS.business_timezone)


def utc_now() -> datetime:
    return datetime.now(UTC)


def now_iso() -> str:
    return utc_now().isoformat()


def today() -> date:
    return datetime.now(BUSINESS_TZ).date()
