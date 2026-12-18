import time
from datetime import date, datetime, timedelta

import pytest

from backend import clock
from backend.main import create_app
from backend.tests.conftest import local_client, settings_for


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


# ---------- Today from the device (X-Today) ----------


@pytest.fixture
def unpinned_app(engine, tmp_path):
    """The app without ACCOUNTABLE_TODAY, so today comes from X-Today or the server's date."""
    clock.set_today(None)
    return create_app(settings_for(tmp_path / "accountable.db", today=None))


def _dashboard_today(app, x_today: str | None) -> date:
    client = local_client(app)
    headers = {"X-Today": x_today} if x_today is not None else {}
    if x_today is None:
        client.headers.pop("X-Today")
    return date.fromisoformat(client.get("/api/dashboard", headers=headers).json()["today"])


@pytest.mark.parametrize("days", [1, -1])
def test_today_is_the_date_the_device_sends(unpinned_app, days):
    device_date = datetime.now().astimezone().date() + timedelta(days=days)
    assert _dashboard_today(unpinned_app, device_date.isoformat()) == device_date


@pytest.mark.parametrize("sent", [None, "", "tomorrow", "2026-13-01", "20261215", "1999-01-01", "2026-12-15T00:00"])
def test_without_a_valid_x_today_it_is_the_servers_date(unpinned_app, sent):
    assert _dashboard_today(unpinned_app, sent) == datetime.now().astimezone().date()


def test_a_pinned_date_comes_before_x_today(app):
    device_date = (datetime.now().astimezone().date() + timedelta(days=1)).isoformat()
    assert _dashboard_today(app, device_date) == date(2026, 12, 15)


def test_outside_a_request_today_is_the_servers_date():
    clock.set_today(None)
    assert clock.device_date("2020-01-01") is None
    assert clock.today() == datetime.now().astimezone().date()
