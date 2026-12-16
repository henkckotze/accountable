"""Deleting records and saying first what will happen to linked records (spec 3, Deleting).

The foreign keys do the work: SET NULL keeps an organization's contacts and deals, RESTRICT stops a
main contact being deleted, and CASCADE removes activities and timeline entries with their record.
"""

from dataclasses import dataclass, field

from sqlalchemy import Connection, delete, func, select

from backend.errors import ContactBlocked, NotFound
from backend.rules import positions
from backend.tables import activities, contacts, deals, organizations


@dataclass
class Impact:
    contacts: int = 0
    deals: int = 0
    activities: int = 0
    blocking_deals: list[dict] = field(default_factory=list)


def _count(conn: Connection, table, *where) -> int:
    return conn.execute(select(func.count()).select_from(table).where(*where)).scalar_one()


def _exists(conn: Connection, table, record_id: int) -> bool:
    return conn.execute(select(table.c.id).where(table.c.id == record_id)).first() is not None


def blocking_deals(conn: Connection, contact_id: int) -> list[dict]:
    rows = conn.execute(
        select(deals.c.id, deals.c.name).where(deals.c.main_contact_id == contact_id).order_by(deals.c.name)
    )
    return [{"id": r.id, "name": r.name} for r in rows]


def organization_impact(conn: Connection, organization_id: int) -> Impact:
    if not _exists(conn, organizations, organization_id):
        raise NotFound("Organization")
    return Impact(
        contacts=_count(conn, contacts, contacts.c.organization_id == organization_id),
        deals=_count(conn, deals, deals.c.organization_id == organization_id),
    )


def contact_impact(conn: Connection, contact_id: int) -> Impact:
    if not _exists(conn, contacts, contact_id):
        raise NotFound("Contact")
    return Impact(
        activities=_count(conn, activities, activities.c.contact_id == contact_id),
        blocking_deals=blocking_deals(conn, contact_id),
    )


def deal_impact(conn: Connection, deal_id: int) -> Impact:
    if not _exists(conn, deals, deal_id):
        raise NotFound("Deal")
    return Impact(activities=_count(conn, activities, activities.c.deal_id == deal_id))


def delete_organization(conn: Connection, organization_id: int) -> None:
    if conn.execute(delete(organizations).where(organizations.c.id == organization_id)).rowcount == 0:
        raise NotFound("Organization")


def delete_contact(conn: Connection, contact_id: int) -> None:
    if not _exists(conn, contacts, contact_id):
        raise NotFound("Contact")
    blocking = blocking_deals(conn, contact_id)
    if blocking:
        raise ContactBlocked(blocking)
    conn.execute(delete(contacts).where(contacts.c.id == contact_id))


def delete_deal(conn: Connection, deal_id: int) -> None:
    stage = conn.execute(select(deals.c.stage).where(deals.c.id == deal_id)).scalar_one_or_none()
    if stage is None:
        raise NotFound("Deal")
    conn.execute(delete(deals).where(deals.c.id == deal_id))
    positions.close_gap(conn, stage)


def delete_activity(conn: Connection, activity_id: int) -> None:
    if conn.execute(delete(activities).where(activities.c.id == activity_id)).rowcount == 0:
        raise NotFound("Activity")
