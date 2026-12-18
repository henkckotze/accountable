from datetime import UTC, date, datetime, timedelta

import pytest

from backend.rules import dashboard as dash
from backend.rules.stages import change_stage
from backend.teammates import MAYA
from backend.tests import builders as b
from backend.tests.builders import ago
from backend.tests.conftest import TODAY


def _local(y, m, d, hh=0, mm=0):
    """A local time on this computer, as an aware UTC time."""
    return datetime(y, m, d, hh, mm).astimezone().astimezone(UTC)


def test_the_last_12_months_are_this_month_and_the_11_before(conn):
    months = dash.last_12_months(TODAY)
    assert months[0] == date(2026, 1, 1)
    assert months[-1] == date(2026, 12, 1)
    assert len(months) == 12
    assert dash.last_12_months(date(2027, 3, 31))[0] == date(2026, 4, 1)


def test_revenue_won_and_deals_closed_by_month_including_the_edges(conn):
    contact_id = b.contact(conn, status="customer")
    for value, close in [
        (1_000, date(2026, 1, 1)),  # first day of the window
        (2_000, date(2025, 12, 31)),  # the day before: left out
        (4_000, date(2026, 12, 15)),  # today, the current month
        (8_000, date(2026, 12, 31)),  # later this month still counts in this month
        (16_000, date(2026, 6, 10)),
    ]:
        b.deal(conn, contact_id, stage="won", value=value, close_date=close)
    for close in [date(2026, 1, 15), date(2025, 12, 20), date(2026, 12, 1)]:
        b.deal(conn, contact_id, stage="lost", value=999, close_date=close)
    b.deal(conn, contact_id, stage="negotiation", value=50_000, close_date=date(2026, 12, 2))  # open: not closed

    result = dash.dashboard(conn, TODAY)
    months = {m["month"]: m for m in result["months"]}
    assert list(months) == [f"2026-{m:02d}" for m in range(1, 13)]
    assert months["2026-01"] == {"month": "2026-01", "revenue_won": 1_000, "won": 1, "lost": 1}
    assert months["2026-06"] == {"month": "2026-06", "revenue_won": 16_000, "won": 1, "lost": 0}
    assert months["2026-12"] == {"month": "2026-12", "revenue_won": 12_000, "won": 2, "lost": 1}
    assert months["2026-03"] == {"month": "2026-03", "revenue_won": 0, "won": 0, "lost": 0}
    assert result["revenue_won"] == 29_000
    assert (result["won_count"], result["lost_count"]) == (4, 2)


def test_open_value_count_and_expected_revenue_by_stage_are_exact(conn):
    contact_id = b.contact(conn)
    b.deal(conn, contact_id, stage="new", value=10_000)  # 10%
    b.deal(conn, contact_id, stage="new", value=5_000, probability=20)  # set by hand
    b.deal(conn, contact_id, stage="proposal", value=12_345, probability=33)
    b.deal(conn, contact_id, stage="won", value=99_000)
    b.deal(conn, contact_id, stage="lost", value=77_000)

    result = dash.dashboard(conn, TODAY)
    stages = {s["stage"]: s for s in result["open_by_stage"]}
    assert list(stages) == ["new", "qualified", "proposal", "negotiation"]
    assert stages["new"] == {"stage": "new", "count": 2, "value": 15_000, "expected": 2_000}
    assert stages["qualified"] == {"stage": "qualified", "count": 0, "value": 0, "expected": 0}
    assert stages["proposal"]["expected"] == pytest.approx(4_073.85)
    assert result["open_totals"]["count"] == 3
    assert result["open_totals"]["value"] == 27_345
    assert result["open_totals"]["expected"] == pytest.approx(6_073.85)


def test_the_funnel_counts_how_far_each_deal_got(conn):
    contact_id = b.contact(conn, status="customer")
    this_year = _local(2026, 3, 1, 9)
    b.deal(conn, contact_id, stage="new", value=10_000, created_at=this_year)
    b.deal(conn, contact_id, stage="proposal", value=12_345, created_at=this_year)
    b.deal(conn, contact_id, stage="won", value=20_000, created_at=this_year)
    lost = b.deal(conn, contact_id, stage="negotiation", value=7_000, created_at=this_year)
    change_stage(conn, lost, "lost", by=MAYA.id)  # lost from Negotiation
    b.deal(conn, contact_id, stage="lost", value=3_000, created_at=this_year)  # created at Lost: New only
    moved_back = b.deal(conn, contact_id, stage="negotiation", value=4_000, created_at=this_year)
    change_stage(conn, moved_back, "qualified", by=MAYA.id)  # counts at its current stage, even though it got further
    b.deal(conn, contact_id, stage="won", value=500_000, created_at=_local(2025, 12, 31, 23, 59))  # too old
    b.deal(conn, contact_id, stage="new", value=1, created_at=_local(2026, 1, 1, 0, 0))  # the first moment counts

    funnel = {f["stage"]: f["value"] for f in dash.dashboard(conn, TODAY)["funnel"]}
    assert list(funnel) == ["new", "qualified", "proposal", "negotiation", "won"]
    assert funnel == {
        "new": 10_000 + 12_345 + 20_000 + 7_000 + 3_000 + 4_000 + 1,
        "qualified": 12_345 + 20_000 + 7_000 + 4_000,
        "proposal": 12_345 + 20_000 + 7_000,
        "negotiation": 20_000 + 7_000,
        "won": 20_000,
    }


def test_a_deal_lost_twice_counts_from_the_stage_of_its_latest_loss(conn):
    contact_id = b.contact(conn)
    deal_id = b.deal(conn, contact_id, stage="qualified", value=1_000)
    change_stage(conn, deal_id, "lost", by=MAYA.id)
    change_stage(conn, deal_id, "proposal", by=MAYA.id)
    change_stage(conn, deal_id, "lost", by=MAYA.id)
    funnel = {f["stage"]: f["value"] for f in dash.funnel(conn, TODAY)}
    assert funnel == {"new": 1_000, "qualified": 1_000, "proposal": 1_000, "negotiation": 0, "won": 0}


def test_follow_ups_and_recent_activity(conn):
    contact_id = b.contact(conn)
    deal_id = b.deal(conn, contact_id, stage="proposal")
    overdue = b.activity(conn, contact_id=contact_id, follow_up_date=TODAY - timedelta(days=2), occurred_at=ago(days=9))
    soon = b.activity(conn, deal_id=deal_id, follow_up_date=TODAY + timedelta(days=3), occurred_at=ago(days=8))
    for i in range(10):
        b.activity(conn, contact_id=contact_id, occurred_at=ago(days=7, minutes=i))
    change_stage(conn, deal_id, "won", by=MAYA.id)

    result = dash.dashboard(conn, TODAY)
    assert [f["id"] for f in result["follow_ups"]["overdue"]] == [overdue]
    assert [f["id"] for f in result["follow_ups"]["due_soon"]] == [soon]
    recent = result["recent_activity"]
    assert len(recent) == 10
    assert [e["kind"] for e in recent[:3]] == ["stage_changed", "became_customer", "activity"]
    assert result["today"] == TODAY
