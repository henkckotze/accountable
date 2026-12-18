"""Today is the date on the person's device, sent as X-Today, not the server's date (criterion 7).

The server's clock is frozen at noon UTC on the last or first day of a month, so a device a day ahead or a
day behind is in another month. Late deals are worked out in the browser, from the device's own date.
"""

from datetime import UTC, date, datetime, timedelta

import pytest

from backend import clock
from backend.main import create_app
from backend.tests.conftest import Api, local_client, settings_for

CASES = {
    "a day ahead": (date(2026, 12, 31), date(2027, 1, 1)),
    "a day behind": (date(2027, 1, 1), date(2026, 12, 31)),
}


def _frozen_at(day: date):
    instant = datetime(day.year, day.month, day.day, 12, tzinfo=UTC)

    class Frozen(datetime):
        @classmethod
        def now(cls, tz=None):
            return instant.astimezone(tz) if tz else instant.astimezone().replace(tzinfo=None)

    return Frozen


@pytest.fixture(params=CASES, ids=list(CASES))
def case(request, engine, tmp_path, monkeypatch):
    server_date, device_date = CASES[request.param]
    monkeypatch.setattr(clock, "datetime", _frozen_at(server_date))
    clock.set_today(None)
    app = create_app(settings_for(tmp_path / "accountable.db", today=None))
    client = local_client(app)
    client.headers["X-Today"] = device_date.isoformat()
    return Api(client), server_date, device_date


def test_the_server_really_is_on_another_date(case):
    _, server_date, device_date = case
    assert clock.today() == server_date != device_date


def test_the_dashboards_months_end_with_the_devices_month(case):
    api, _, device_date = case
    ann = api.contact("Ann Avery")
    api.deal(ann["id"], stage="won", value=5_000)
    dashboard = api.get("/dashboard")
    assert dashboard["today"] == device_date.isoformat()
    assert dashboard["months"][-1]["month"] == f"{device_date.year}-{device_date.month:02d}"
    assert dashboard["months"][-1]["won"] == 1
    assert dashboard["revenue_won"] == 5_000


def test_won_sets_the_close_date_to_the_devices_today(case):
    api, _, device_date = case
    ann = api.contact("Ann Avery")
    moved = api.post(f"/deals/{api.deal(ann['id'])['id']}/move", {"stage": "won", "index": 0}, status=200)
    assert moved["deal"]["close_date"] == device_date.isoformat()
    edited = api.patch(f"/deals/{api.deal(ann['id'], name='Other')['id']}", {"stage": "lost"})
    assert edited["close_date"] == device_date.isoformat()


def test_a_new_deals_close_date_is_30_days_after_the_devices_today(case):
    api, _, device_date = case
    deal = api.deal(api.contact("Ann Avery")["id"])
    assert deal["close_date"] == (device_date + timedelta(days=30)).isoformat()


def test_overdue_follow_ups_follow_the_devices_today(case):
    api, server_date, device_date = case
    ann = api.contact("Ann Avery")
    on_server_date = api.activity(contact_id=ann["id"], follow_up_date=server_date.isoformat())["id"]
    on_device_date = api.activity(contact_id=ann["id"], follow_up_date=device_date.isoformat())["id"]
    follow_ups = api.get("/dashboard")["follow_ups"]
    overdue = [f["id"] for f in follow_ups["overdue"]]
    due_soon = [f["id"] for f in follow_ups["due_soon"]]
    if device_date > server_date:
        assert (overdue, due_soon) == ([on_server_date], [on_device_date])
    else:
        assert (overdue, due_soon) == ([], [on_device_date, on_server_date])
