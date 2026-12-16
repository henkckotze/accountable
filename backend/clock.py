"""The app's clock. All date logic uses today() and now(), never date.today() or datetime.now().

With a pinned date (ACCOUNTABLE_TODAY), now() is the real time moved by a whole number of days,
so that it falls on that date at the moment the date is pinned. Time still moves forward, so new
timeline entries keep their order, and the browser's clock (moved the same way) agrees with it.
"""

from datetime import UTC, date, datetime, timedelta

_shift = timedelta(0)


def set_today(pinned: date | None) -> None:
    """Pin today's date, or go back to the real date with None."""
    global _shift
    if pinned is None:
        _shift = timedelta(0)
    else:
        _shift = timedelta(days=(pinned - datetime.now().astimezone().date()).days)


def now() -> datetime:
    """The current time in UTC, moved to the pinned date if there is one."""
    return datetime.now(UTC) + _shift


def today() -> date:
    """Today's date on this computer, moved to the pinned date if there is one."""
    return now().astimezone().date()
