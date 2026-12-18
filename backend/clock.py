"""The app's clock. All date logic uses today() and now(), never date.today() or datetime.now().

Today is ACCOUNTABLE_TODAY if the tests pinned it, then the date on the person's device, which the
browser sends as X-Today, then the server's own date (architecture.md, Today's date on the server).

With a pinned date, now() is the real time moved by a whole number of days, so that it falls on that date
at the moment the date is pinned. Time still moves forward, so new timeline entries keep their order, and
the browser's clock (moved the same way) agrees with it. Without one, now() is the server's time in UTC.
"""

import re
from contextvars import ContextVar
from datetime import UTC, date, datetime, timedelta

_shift = timedelta(0)
_pinned = False
_device_today: ContextVar[date | None] = ContextVar("device_today", default=None)

ISO_DATE = re.compile(r"\d{4}-\d{2}-\d{2}")
# Time zones run from 12 hours behind UTC to 14 ahead, so a device's date is within a day of UTC's.
# Anything further off isn't a real device's date.
DEVICE_DATE_RANGE = timedelta(days=2)


def set_today(pinned: date | None) -> None:
    """Pin today's date, or go back to the real date with None."""
    global _shift, _pinned
    _pinned = pinned is not None
    if pinned is None:
        _shift = timedelta(0)
    else:
        _shift = timedelta(days=(pinned - datetime.now().astimezone().date()).days)


def now() -> datetime:
    """The current time in UTC, moved to the pinned date if there is one."""
    return datetime.now(UTC) + _shift


def today() -> date:
    """The pinned date, then the device's date for this request, then the server's date."""
    if _pinned:
        return now().astimezone().date()
    return _device_today.get() or datetime.now().astimezone().date()


def device_date(header: str | None) -> date | None:
    """The date in an X-Today header, such as 2026-12-15, or None if it isn't a device's date today."""
    if header is None or not ISO_DATE.fullmatch(header.strip()):
        return None
    try:
        sent = date.fromisoformat(header.strip())
    except ValueError:
        return None
    return sent if abs(sent - datetime.now(UTC).date()) <= DEVICE_DATE_RANGE else None


class DeviceToday:
    """ASGI middleware that puts each request's X-Today in a context variable for today().

    FastAPI runs the routes, which are plain functions, on worker threads. A context variable set here,
    before the route is called, reaches those threads. One set in a dependency wouldn't.
    """

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        header = next((value.decode("latin-1") for key, value in scope["headers"] if key == b"x-today"), None)
        token = _device_today.set(device_date(header))
        try:
            await self.app(scope, receive, send)
        finally:
            _device_today.reset(token)
