"""Every dashboard figure (spec 5.3, concern 8). Amounts are exact: only the frontend rounds."""

import calendar
from collections.abc import Iterable
from datetime import UTC, date, datetime, time
from typing import TypedDict

from sqlalchemy import Connection, func, select

from backend.constants import FUNNEL_STAGES, OPEN_STAGES, STAGES
from backend.rules.followups import followups
from backend.rules.timelines import recent_entries
from backend.tables import deals, events

RECENT_ACTIVITY = 10


class MonthFigures(TypedDict):
    month: str  # such as "2026-12"
    revenue_won: int
    won: int
    lost: int


def expected_revenue(value: int, probability: int) -> float:
    """A deal's value times its probability divided by 100."""
    return value * probability / 100


def total_expected(pairs: Iterable[tuple[int, int]]) -> float:
    """Adds the exact amounts: the sum of value times probability, divided by 100 once."""
    return sum(value * probability for value, probability in pairs) / 100


def last_12_months(today: date) -> list[date]:
    """The first day of the current month and of the 11 before it, oldest first."""
    months = []
    for back in range(11, -1, -1):
        year, month = today.year, today.month - back
        while month <= 0:
            month += 12
            year -= 1
        months.append(date(year, month, 1))
    return months


def _month_end(first: date) -> date:
    return date(first.year, first.month, calendar.monthrange(first.year, first.month)[1])


def _key(d: date) -> str:
    return f"{d.year:04d}-{d.month:02d}"


def months_closed(conn: Connection, today: date) -> list[MonthFigures]:
    """Revenue won and deals won and lost in each of the last 12 months, by close date."""
    months = last_12_months(today)
    buckets: dict[str, MonthFigures] = {
        _key(m): {"month": _key(m), "revenue_won": 0, "won": 0, "lost": 0} for m in months
    }
    rows = conn.execute(
        select(deals.c.stage, deals.c.value, deals.c.close_date).where(
            deals.c.stage.in_(("won", "lost")),
            deals.c.close_date >= months[0],
            deals.c.close_date <= _month_end(months[-1]),
        )
    )
    for row in rows:
        bucket = buckets[_key(row.close_date)]
        if row.stage == "won":
            bucket["revenue_won"] += row.value
            bucket["won"] += 1
        else:
            bucket["lost"] += 1
    return list(buckets.values())


def open_by_stage(conn: Connection) -> list[dict]:
    """The number, value and expected revenue of the open deals at each open stage."""
    rows = {
        r.stage: r
        for r in conn.execute(
            select(
                deals.c.stage,
                func.count().label("count"),
                func.coalesce(func.sum(deals.c.value), 0).label("value"),
                func.coalesce(func.sum(deals.c.value * deals.c.probability), 0).label("weighted"),
            )
            .where(deals.c.stage.in_(OPEN_STAGES))
            .group_by(deals.c.stage)
        )
    }
    out = []
    for stage in OPEN_STAGES:
        r = rows.get(stage)
        out.append(
            {
                "stage": stage,
                "count": r.count if r else 0,
                "value": r.value if r else 0,
                "expected": (r.weighted if r else 0) / 100,
            }
        )
    return out


def open_totals(conn: Connection) -> dict:
    """The number, value and expected revenue of all open deals."""
    r = conn.execute(
        select(
            func.count().label("count"),
            func.coalesce(func.sum(deals.c.value), 0).label("value"),
            func.coalesce(func.sum(deals.c.value * deals.c.probability), 0).label("weighted"),
        ).where(deals.c.stage.in_(OPEN_STAGES))
    ).one()
    return {"count": r.count, "value": r.value, "expected": r.weighted / 100}


def funnel(conn: Connection, today: date) -> list[dict]:
    """The value of the deals created in the last 12 months that got at least as far as each stage.

    An open deal counts at its stage and every stage before it, a won deal at every stage, and a lost
    deal up to the stage it was lost from. A deal created at Lost has no stage it was lost from, so it
    counts at New only.
    """
    since = datetime.combine(last_12_months(today)[0], time()).astimezone().astimezone(UTC)
    rows = conn.execute(select(deals.c.id, deals.c.stage, deals.c.value).where(deals.c.created_at >= since)).all()
    lost_ids = [r.id for r in rows if r.stage == "lost"]
    lost_from: dict[int, str] = {}
    if lost_ids:
        moves = conn.execute(
            select(events.c.deal_id, events.c.from_stage)
            .where(events.c.kind == "stage_changed", events.c.to_stage == "lost", events.c.deal_id.in_(lost_ids))
            .order_by(events.c.occurred_at, events.c.id)
        )
        for move in moves:
            lost_from[move.deal_id] = move.from_stage  # the latest move to Lost wins

    values = [0] * len(FUNNEL_STAGES)
    last = len(FUNNEL_STAGES) - 1
    for r in rows:
        if r.stage == "lost":
            reach = STAGES.index(lost_from[r.id]) if r.id in lost_from else 0
        else:
            reach = STAGES.index(r.stage)
        for i in range(min(reach, last) + 1):
            values[i] += r.value
    return [{"stage": stage, "value": values[i]} for i, stage in enumerate(FUNNEL_STAGES)]


def dashboard(conn: Connection, today: date) -> dict:
    months = months_closed(conn, today)
    stages = open_by_stage(conn)
    return {
        "today": today,
        "months": months,
        "revenue_won": sum(m["revenue_won"] for m in months),
        "won_count": sum(m["won"] for m in months),
        "lost_count": sum(m["lost"] for m in months),
        "open_by_stage": stages,
        "open_totals": open_totals(conn),
        "funnel": funnel(conn, today),
        "follow_ups": followups(conn, today),
        "recent_activity": recent_entries(conn, RECENT_ACTIVITY),
    }
