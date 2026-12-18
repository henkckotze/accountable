"""Timelines (spec 3, Timelines): activities and app entries, newest first, each entry once.

A contact's timeline is put together each time it's shown, from the deals where they're currently the
main contact (concern 7), so changing a deal's main contact moves its entries to the new contact.
"""

from typing import Any

from sqlalchemy import Connection, String, cast, literal, null, or_, select, true, union_all

from backend import people
from backend.constants import TIMELINE_PAGE
from backend.tables import activities, contacts, deals, events


def _activity_rows(where):
    return select(
        literal("activity").label("kind"),
        activities.c.id,
        activities.c.occurred_at,
        activities.c.type,
        activities.c.description,
        activities.c.follow_up_date,
        activities.c.follow_up_done,
        cast(null(), String).label("from_stage"),
        cast(null(), String).label("to_stage"),
        cast(null(), String).label("deal_name"),
        activities.c.deal_id,
        activities.c.contact_id,
        activities.c.created_by,
    ).where(where)


def _event_rows(where):
    return select(
        events.c.kind,
        events.c.id,
        events.c.occurred_at,
        cast(null(), String).label("type"),
        cast(null(), String).label("description"),
        null().label("follow_up_date"),
        null().label("follow_up_done"),
        events.c.from_stage,
        events.c.to_stage,
        events.c.deal_name,
        events.c.deal_id,
        events.c.contact_id,
        cast(null(), String).label("created_by"),
    ).where(where)


def _page(conn: Connection, activity_where, event_where, limit: int, offset: int) -> tuple[list[dict], bool]:
    rows = union_all(_activity_rows(activity_where), _event_rows(event_where)).subquery()
    query = (
        select(rows).order_by(rows.c.occurred_at.desc(), rows.c.id.desc(), rows.c.kind).limit(limit + 1).offset(offset)
    )
    found = conn.execute(query).all()
    return _describe(conn, found[:limit]), len(found) > limit


def _describe(conn: Connection, rows) -> list[dict]:
    """Adds the deal and contact each entry belongs to, and who logged each activity. An entry on a deal
    also names its main contact."""
    deal_ids = {r.deal_id for r in rows if r.deal_id is not None}
    deal_info = {}
    if deal_ids:
        for d in conn.execute(
            select(deals.c.id, deals.c.name, deals.c.main_contact_id).where(deals.c.id.in_(deal_ids))
        ):
            deal_info[d.id] = d
    contact_ids = {r.contact_id for r in rows if r.contact_id is not None}
    contact_ids |= {d.main_contact_id for d in deal_info.values()}
    contact_names = {}
    if contact_ids:
        contact_names = dict(
            conn.execute(select(contacts.c.id, contacts.c.name).where(contacts.c.id.in_(contact_ids))).all()
        )

    logged_by = people.find(conn, (r.created_by for r in rows))

    entries = []
    for r in rows:
        deal = deal_info.get(r.deal_id)
        contact_id = deal.main_contact_id if deal is not None else r.contact_id
        entry: dict[str, Any] = {
            "key": f"{'activity' if r.kind == 'activity' else 'event'}-{r.id}",
            "kind": r.kind,
            "id": r.id,
            "occurred_at": r.occurred_at,
            "deal": {"id": deal.id, "name": deal.name} if deal is not None else None,
            "contact": {"id": contact_id, "name": contact_names[contact_id]} if contact_id is not None else None,
            "activity": None,
            "from_stage": r.from_stage,
            "to_stage": r.to_stage,
            "deal_name": r.deal_name,
        }
        if r.kind == "activity":
            entry["activity"] = {
                "id": r.id,
                "type": r.type,
                "description": r.description,
                "occurred_at": r.occurred_at,
                "follow_up_date": r.follow_up_date,
                "follow_up_done": bool(r.follow_up_done),
                "deal_id": r.deal_id,
                "contact_id": r.contact_id,
                "created_by": logged_by.get(r.created_by) if r.created_by is not None else None,
            }
        entries.append(entry)
    return entries


def deal_timeline(conn: Connection, deal_id: int, limit: int = TIMELINE_PAGE, offset: int = 0):
    """The deal's activities and stage changes."""
    return _page(conn, activities.c.deal_id == deal_id, events.c.deal_id == deal_id, limit, offset)


def contact_timeline(conn: Connection, contact_id: int, limit: int = TIMELINE_PAGE, offset: int = 0):
    """The contact's own activities and "Became a customer" entries, and everything from the deals
    where they're currently the main contact."""
    their_deals = select(deals.c.id).where(deals.c.main_contact_id == contact_id)
    return _page(
        conn,
        or_(activities.c.contact_id == contact_id, activities.c.deal_id.in_(their_deals)),
        or_(events.c.contact_id == contact_id, events.c.deal_id.in_(their_deals)),
        limit,
        offset,
    )


def organization_timeline(conn: Connection, organization_id: int, limit: int = TIMELINE_PAGE, offset: int = 0):
    """Every entry from the timelines of the organization's contacts and deals, each shown once."""
    its_contacts = select(contacts.c.id).where(contacts.c.organization_id == organization_id)
    its_deals = select(deals.c.id).where(
        or_(deals.c.organization_id == organization_id, deals.c.main_contact_id.in_(its_contacts))
    )
    return _page(
        conn,
        or_(activities.c.contact_id.in_(its_contacts), activities.c.deal_id.in_(its_deals)),
        or_(events.c.contact_id.in_(its_contacts), events.c.deal_id.in_(its_deals)),
        limit,
        offset,
    )


def recent_entries(conn: Connection, limit: int = 10) -> list[dict]:
    """The newest entries across the app, of every kind (the dashboard's recent activity)."""
    entries, _ = _page(conn, true(), true(), limit, 0)
    return entries
