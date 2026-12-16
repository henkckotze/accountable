"""Late deals and follow-ups (spec 3, concern 11)."""

from datetime import date, timedelta

from sqlalchemy import Connection, false, select

from backend.constants import OPEN_STAGES
from backend.tables import activities, contacts, deals

DUE_SOON_DAYS = 7


def is_late(stage: str, close_date: date, today: date) -> bool:
    """A deal is late when its stage is open and its close date is before today."""
    return stage in OPEN_STAGES and close_date < today


def follow_up_state(follow_up_date: date | None, done: bool, today: date) -> str:
    """'none', 'done', 'overdue' (before today), 'due_soon' (today to 7 days after) or 'later'."""
    if follow_up_date is None:
        return "none"
    if done:
        return "done"
    if follow_up_date < today:
        return "overdue"
    if follow_up_date <= today + timedelta(days=DUE_SOON_DAYS):
        return "due_soon"
    return "later"


def followups(conn: Connection, today: date) -> dict[str, list[dict]]:
    """Overdue follow-ups, oldest first, and those due in the next 7 days, soonest first."""
    base = (
        select(
            activities.c.id,
            activities.c.type,
            activities.c.description,
            activities.c.follow_up_date,
            activities.c.deal_id,
            activities.c.contact_id,
            deals.c.name.label("deal_name"),
            contacts.c.name.label("contact_name"),
        )
        .select_from(
            activities.outerjoin(deals, deals.c.id == activities.c.deal_id).outerjoin(
                contacts, contacts.c.id == activities.c.contact_id
            )
        )
        .where(activities.c.follow_up_date.is_not(None), activities.c.follow_up_done == false())
        .order_by(activities.c.follow_up_date, activities.c.id)
    )
    overdue = conn.execute(base.where(activities.c.follow_up_date < today)).all()
    due_soon = conn.execute(
        base.where(
            activities.c.follow_up_date >= today,
            activities.c.follow_up_date <= today + timedelta(days=DUE_SOON_DAYS),
        )
    ).all()
    return {"overdue": [_item(r) for r in overdue], "due_soon": [_item(r) for r in due_soon]}


def _item(row) -> dict:
    return {
        "id": row.id,
        "type": row.type,
        "description": row.description,
        "follow_up_date": row.follow_up_date,
        "deal": {"id": row.deal_id, "name": row.deal_name} if row.deal_id is not None else None,
        "contact": {"id": row.contact_id, "name": row.contact_name} if row.contact_id is not None else None,
    }
