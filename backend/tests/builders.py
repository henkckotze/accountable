"""Hand-built records for the rule tests, inserted directly so each test says exactly what it has."""

from datetime import date, datetime, timedelta

from sqlalchemy import Connection, select

from backend import clock, db
from backend.constants import USUAL_PROBABILITY
from backend.rules import positions
from backend.tables import activities, contacts, deals, events, organizations, with_name_key


def _who(by: str | None) -> dict:
    """Who added the record, as a teammate's user id, or no one, as on records from before sign-in."""
    return {"created_by": by, "updated_by": by}


def org(conn: Connection, name: str = "Brightline Logistics", by: str | None = None, **fields) -> int:
    now = clock.now()
    values = {"name": name, "created_at": now, "updated_at": now, **_who(by), **fields}
    return db.insert_row(conn, organizations, **with_name_key(values))


def contact(conn: Connection, name: str = "Sarah Chen", status: str = "lead", by: str | None = None, **fields) -> int:
    now = clock.now()
    values = {"name": name, "status": status, "created_at": now, "updated_at": now, **_who(by), **fields}
    return db.insert_row(conn, contacts, **with_name_key(values))


def deal(
    conn: Connection,
    main_contact_id: int,
    name: str = "Brightline renewal",
    stage: str = "new",
    value: int = 10_000,
    probability: int | None = None,
    close_date: date | None = None,
    position: int | None = None,
    created_at: datetime | None = None,
    by: str | None = None,
    **fields,
) -> int:
    now = clock.now()
    values = {
        **_who(by),
        "name": name,
        "main_contact_id": main_contact_id,
        "stage": stage,
        "value": value,
        "probability": USUAL_PROBABILITY[stage] if probability is None else probability,
        "close_date": close_date or clock.today() + timedelta(days=30),
        "position": -1 if position is None else position,
        "created_at": created_at or now,
        "updated_at": now,
        **fields,
    }
    deal_id = db.insert_row(conn, deals, **with_name_key(values))
    if position is None:
        positions.put_on_top(conn, deal_id, stage, stage)
    return deal_id


def activity(
    conn: Connection,
    contact_id: int | None = None,
    deal_id: int | None = None,
    type: str = "note",
    description: str = "Talked through the renewal terms",
    occurred_at: datetime | None = None,
    follow_up_date: date | None = None,
    follow_up_done: bool = False,
    by: str | None = None,
) -> int:
    now = clock.now()
    values = {
        **_who(by),
        "type": type,
        "contact_id": contact_id,
        "deal_id": deal_id,
        "description": description,
        "occurred_at": occurred_at or now,
        "follow_up_date": follow_up_date,
        "follow_up_done": follow_up_done,
        "created_at": now,
        "updated_at": now,
    }
    return db.insert_row(conn, activities, **values)


def stage_event(conn: Connection, deal_id: int, from_stage: str, to_stage: str, occurred_at: datetime) -> int:
    values = {
        "kind": "stage_changed",
        "deal_id": deal_id,
        "from_stage": from_stage,
        "to_stage": to_stage,
        "occurred_at": occurred_at,
    }
    return db.insert_row(conn, events, **values)


def get_deal(conn: Connection, deal_id: int):
    return conn.execute(select(deals).where(deals.c.id == deal_id)).one()


def get_contact(conn: Connection, contact_id: int):
    return conn.execute(select(contacts).where(contacts.c.id == contact_id)).one()


def events_of(conn: Connection, **where):
    query = select(events).order_by(events.c.id)
    for column, value in where.items():
        query = query.where(events.c[column] == value)
    return conn.execute(query).all()


def ago(**kwargs) -> datetime:
    """A time before now, such as ago(days=2)."""
    return clock.now() - timedelta(**kwargs)
