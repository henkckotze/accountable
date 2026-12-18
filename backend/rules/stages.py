"""Changing a deal's stage (spec 3, rules 1 to 6). Every route that changes a stage goes through here."""

from dataclasses import dataclass
from datetime import date, datetime

from sqlalchemy import Connection, insert, select, update

from backend import clock
from backend.constants import CLOSED_STAGES, USUAL_PROBABILITY
from backend.tables import contacts, deals, events


@dataclass(frozen=True)
class StageChange:
    from_stage: str
    to_stage: str
    contact_became_customer: bool


def make_customer(conn: Connection, contact_id: int, deal_name: str, when: datetime, by: str) -> bool:
    """Makes the contact a customer with a "Became a customer" entry. False if they already were one.

    It counts as a change to the contact by the person who won the deal.
    """
    status = conn.execute(select(contacts.c.status).where(contacts.c.id == contact_id)).scalar_one()
    if status == "customer":
        return False
    conn.execute(
        update(contacts).where(contacts.c.id == contact_id).values(status="customer", updated_by=by, updated_at=when)
    )
    conn.execute(
        insert(events).values(kind="became_customer", contact_id=contact_id, deal_name=deal_name, occurred_at=when)
    )
    return True


def change_stage(
    conn: Connection,
    deal_id: int,
    new_stage: str,
    *,
    by: str,
    probability: int | None = None,
    close_date: date | None = None,
) -> StageChange | None:
    """Moves the deal to new_stage and applies the rules. Returns None if the stage is the same.

    A probability or close date sent in the same save is kept (rules 2 and 5). The deal's place in
    its column is set separately, by rules.positions.
    """
    deal = conn.execute(select(deals.c.stage, deals.c.name, deals.c.main_contact_id).where(deals.c.id == deal_id)).one()
    if deal.stage == new_stage:
        return None

    when = clock.now()
    values: dict = {
        "stage": new_stage,
        "probability": USUAL_PROBABILITY[new_stage] if probability is None else probability,
        "updated_by": by,
        "updated_at": when,
    }
    if close_date is not None:
        values["close_date"] = close_date
    elif new_stage in CLOSED_STAGES:
        values["close_date"] = clock.today()
    conn.execute(update(deals).where(deals.c.id == deal_id).values(**values))

    # The customer entry goes in first, so at the same time the stage change reads as the newer of the two.
    became_customer = False
    if new_stage == "won":
        became_customer = make_customer(conn, deal.main_contact_id, deal.name, when, by)
    conn.execute(
        insert(events).values(
            kind="stage_changed", deal_id=deal_id, from_stage=deal.stage, to_stage=new_stage, occurred_at=when
        )
    )
    return StageChange(from_stage=deal.stage, to_stage=new_stage, contact_became_customer=became_customer)


def apply_new_deal_rules(conn: Connection, deal_id: int, *, by: str) -> bool:
    """A deal created at Won makes its main contact a customer, with no "Moved from" entry (concern 12).

    Returns True if the contact became a customer.
    """
    deal = conn.execute(select(deals.c.stage, deals.c.name, deals.c.main_contact_id).where(deals.c.id == deal_id)).one()
    if deal.stage != "won":
        return False
    return make_customer(conn, deal.main_contact_id, deal.name, clock.now(), by)
