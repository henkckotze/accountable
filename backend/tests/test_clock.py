import time
from datetime import date, datetime, timedelta

from backend import clock


def test_pinned_date_sets_today():
    clock.set_today(date(2026, 12, 15))
    assert clock.today() == date(2026, 12, 15)


def test_now_falls_on_the_pinned_day_and_moves_forward():
    clock.set_today(date(2026, 12, 15))
    first = clock.now()
    time.sleep(0.01)
    second = clock.now()
    assert first.astimezone().date() == date(2026, 12, 15)
    assert second > first
    assert first.tzinfo is not None


def test_now_is_the_real_time_moved_by_whole_days():
    clock.set_today(date(2030, 1, 1))
    shift = clock.now() - datetime.now().astimezone()
    days = round(shift / timedelta(days=1))
    assert abs(shift - timedelta(days=days)) < timedelta(seconds=1)


def test_without_a_pinned_date_today_is_the_real_date():
    clock.set_today(None)
    assert clock.today() == datetime.now().astimezone().date()
