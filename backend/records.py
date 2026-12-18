"""Lists, single records, adding and editing for the four kinds of record.

Each function takes a connection inside the caller's transaction. Field values arrive already checked
by backend.schemas; this module checks that linked records exist and applies the rules. Every function that
adds or changes a record takes `by`, the user id of the person doing it (common.md, Who added and changed
a record). A single record shows both people; the lists leave them out.
"""

from datetime import timedelta

from sqlalchemy import Connection, func, select, update

from backend import clock, db, people
from backend.constants import CLOSED_STAGES, OPEN_STAGES, USUAL_PROBABILITY
from backend.errors import FieldErrors, NotFound
from backend.rules import positions
from backend.rules.stages import StageChange, apply_new_deal_rules, change_stage
from backend.tables import activities, contacts, deals, organizations, with_name_key

DEFAULT_CLOSE_DAYS = 30


def _exists(conn: Connection, table, record_id: int | None) -> bool:
    return record_id is not None and conn.execute(select(table.c.id).where(table.c.id == record_id)).first() is not None


def _ref(record_id, name):
    return {"id": record_id, "name": name} if record_id is not None else None


def _check_organization(conn: Connection, organization_id: int | None) -> None:
    if organization_id is not None and not _exists(conn, organizations, organization_id):
        raise FieldErrors({"organization_id": "Choose an organization"})


def _check_main_contact(conn: Connection, contact_id: int) -> None:
    if not _exists(conn, contacts, contact_id):
        raise FieldErrors({"main_contact_id": "Choose a main contact"})


# ---------- Organizations ----------


def list_organizations(conn: Connection) -> list[dict]:
    """Every organization with its contact count, open deal count and open value."""
    contact_counts = (
        select(contacts.c.organization_id, func.count().label("n")).group_by(contacts.c.organization_id).subquery()
    )
    open_deals = (
        select(deals.c.organization_id, func.count().label("n"), func.sum(deals.c.value).label("value"))
        .where(deals.c.stage.in_(OPEN_STAGES))
        .group_by(deals.c.organization_id)
        .subquery()
    )
    query = (
        select(
            organizations,
            func.coalesce(contact_counts.c.n, 0).label("contact_count"),
            func.coalesce(open_deals.c.n, 0).label("open_deal_count"),
            func.coalesce(open_deals.c.value, 0).label("open_value"),
        )
        .select_from(
            organizations.outerjoin(contact_counts, contact_counts.c.organization_id == organizations.c.id).outerjoin(
                open_deals, open_deals.c.organization_id == organizations.c.id
            )
        )
        .order_by(organizations.c.name, organizations.c.id)
    )
    return [dict(row._mapping) for row in conn.execute(query)]


def _with_people(conn: Connection, record: dict) -> dict:
    """Puts the person in place of each user id in created_by and updated_by."""
    found = people.find(conn, (record["created_by"], record["updated_by"]))
    for key in ("created_by", "updated_by"):
        record[key] = found.get(record[key]) if record[key] is not None else None
    return record


def _added(by: str) -> dict:
    now = clock.now()
    return {"created_by": by, "updated_by": by, "created_at": now, "updated_at": now}


def _changed(by: str) -> dict:
    return {"updated_by": by, "updated_at": clock.now()}


def get_organization(conn: Connection, organization_id: int) -> dict:
    row = conn.execute(select(organizations).where(organizations.c.id == organization_id)).first()
    if row is None:
        raise NotFound("Organization")
    org = _with_people(conn, dict(row._mapping))
    org["contacts"] = list_contacts(conn, contacts.c.organization_id == organization_id)
    org_deals = list_deals(conn, deals.c.organization_id == organization_id)
    org["deals"] = sort_record_deals(org_deals)
    open_deals = [d for d in org_deals if d["stage"] in OPEN_STAGES]
    org["open_value"] = sum(d["value"] for d in open_deals)
    org["expected_revenue"] = sum(d["value"] * d["probability"] for d in open_deals) / 100
    org["revenue_won"] = sum(d["value"] for d in org_deals if d["stage"] == "won")
    return org


def create_organization(conn: Connection, fields: dict, by: str) -> int:
    return db.insert_row(conn, organizations, **with_name_key(fields), **_added(by))


def update_organization(conn: Connection, organization_id: int, fields: dict, by: str) -> None:
    if not _exists(conn, organizations, organization_id):
        raise NotFound("Organization")
    if fields:
        conn.execute(
            update(organizations)
            .where(organizations.c.id == organization_id)
            .values(**with_name_key(fields), **_changed(by))
        )


# ---------- Contacts ----------


def _contact_row(row) -> dict:
    m = row._mapping
    out = {c.name: m[c.name] for c in contacts.columns}
    out["organization"] = _ref(m["organization_id"], m["organization_name"])
    return out


def list_contacts(conn: Connection, *where) -> list[dict]:
    """Contacts with their organization, sorted by name."""
    query = (
        select(contacts, organizations.c.name.label("organization_name"))
        .select_from(contacts.outerjoin(organizations, organizations.c.id == contacts.c.organization_id))
        .where(*where)
        .order_by(contacts.c.name, contacts.c.id)
    )
    return [_contact_row(row) for row in conn.execute(query)]


def get_contact(conn: Connection, contact_id: int) -> dict:
    found = list_contacts(conn, contacts.c.id == contact_id)
    if not found:
        raise NotFound("Contact")
    contact = _with_people(conn, found[0])
    contact["deals"] = sort_record_deals(list_deals(conn, deals.c.main_contact_id == contact_id))
    return contact


def create_contact(conn: Connection, fields: dict, by: str) -> int:
    _check_organization(conn, fields.get("organization_id"))
    return db.insert_row(conn, contacts, **with_name_key(fields), **_added(by))


def update_contact(conn: Connection, contact_id: int, fields: dict, by: str) -> None:
    if not _exists(conn, contacts, contact_id):
        raise NotFound("Contact")
    _check_organization(conn, fields.get("organization_id"))
    if fields:
        conn.execute(
            update(contacts).where(contacts.c.id == contact_id).values(**with_name_key(fields), **_changed(by))
        )


# ---------- Deals ----------


def _deal_row(row) -> dict:
    m = row._mapping
    out = {c.name: m[c.name] for c in deals.columns}
    out["organization"] = _ref(m["organization_id"], m["organization_name"])
    out["main_contact"] = _ref(m["main_contact_id"], m["main_contact_name"])
    return out


def list_deals(conn: Connection, *where) -> list[dict]:
    """Deals with their organization, main contact and board position, latest close date first."""
    query = (
        select(
            deals,
            organizations.c.name.label("organization_name"),
            contacts.c.name.label("main_contact_name"),
        )
        .select_from(
            deals.outerjoin(organizations, organizations.c.id == deals.c.organization_id).join(
                contacts, contacts.c.id == deals.c.main_contact_id
            )
        )
        .where(*where)
        .order_by(deals.c.close_date.desc(), deals.c.id)
    )
    return [_deal_row(row) for row in conn.execute(query)]


def sort_record_deals(items: list[dict]) -> list[dict]:
    """A record page's deals: open ones first, soonest close date first, then closed ones, newest first."""
    open_deals = sorted((d for d in items if d["stage"] in OPEN_STAGES), key=lambda d: (d["close_date"], d["id"]))
    closed = sorted((d for d in items if d["stage"] in CLOSED_STAGES), key=lambda d: (d["close_date"], d["id"]))
    return open_deals + closed[::-1]


def get_deal(conn: Connection, deal_id: int) -> dict:
    found = list_deals(conn, deals.c.id == deal_id)
    if not found:
        raise NotFound("Deal")
    return _with_people(conn, found[0])


def create_deal(conn: Connection, fields: dict, by: str) -> int:
    """Adds a deal at the top of its column, with the stage's usual probability and close date unless
    they're given. A deal added at Won makes its main contact a customer (concern 12)."""
    _check_main_contact(conn, fields["main_contact_id"])
    _check_organization(conn, fields.get("organization_id"))
    stage = fields.get("stage") or "new"
    values = with_name_key(fields)
    values["stage"] = stage
    if values.get("probability") is None:
        values["probability"] = USUAL_PROBABILITY[stage]
    if values.get("close_date") is None:
        values["close_date"] = (
            clock.today() if stage in CLOSED_STAGES else clock.today() + timedelta(days=DEFAULT_CLOSE_DAYS)
        )
    deal_id = db.insert_row(conn, deals, **values, position=-1, **_added(by))
    positions.put_on_top(conn, deal_id, stage, stage)
    apply_new_deal_rules(conn, deal_id, by=by)
    return deal_id


def update_deal(conn: Connection, deal_id: int, fields: dict, by: str) -> StageChange | None:
    """Edits a deal. A new stage goes through the stage rules, keeping a probability or close date sent
    in the same save, and puts the deal at the top of its new column."""
    current = conn.execute(select(deals.c.stage).where(deals.c.id == deal_id)).first()
    if current is None:
        raise NotFound("Deal")
    if "main_contact_id" in fields:
        _check_main_contact(conn, fields["main_contact_id"])
    if "organization_id" in fields:
        _check_organization(conn, fields["organization_id"])

    new_stage = fields.get("stage")
    stage_changing = new_stage is not None and new_stage != current.stage
    plain = {
        k: v for k, v in fields.items() if k != "stage" and not (stage_changing and k in ("probability", "close_date"))
    }
    if plain:
        conn.execute(update(deals).where(deals.c.id == deal_id).values(**with_name_key(plain), **_changed(by)))
    if not stage_changing:
        return None
    change = change_stage(
        conn, deal_id, new_stage, by=by, probability=fields.get("probability"), close_date=fields.get("close_date")
    )
    positions.put_on_top(conn, deal_id, current.stage, new_stage)
    return change


def move_deal(conn: Connection, deal_id: int, stage: str, index: int, by: str) -> dict:
    """A move on the board: the deal goes to index in the stage's column, with the stage rules if the
    stage changes. Any move is a change to the deal, but not to the cards renumbered around it."""
    current = conn.execute(select(deals.c.stage).where(deals.c.id == deal_id)).first()
    if current is None:
        raise NotFound("Deal")
    change = change_stage(conn, deal_id, stage, by=by) if stage != current.stage else None
    positions.place(conn, deal_id, current.stage, stage, index)
    conn.execute(update(deals).where(deals.c.id == deal_id).values(**_changed(by)))
    return {
        "deal": get_deal(conn, deal_id),
        "from_stage": current.stage,
        "contact_became_customer": bool(change and change.contact_became_customer),
    }


# ---------- Activities ----------


def get_activity(conn: Connection, activity_id: int) -> dict:
    row = conn.execute(select(activities).where(activities.c.id == activity_id)).first()
    if row is None:
        raise NotFound("Activity")
    out = dict(row._mapping)
    out["follow_up_done"] = bool(out["follow_up_done"])
    return out


def create_activity(conn: Connection, fields: dict, by: str) -> int:
    contact_id, deal_id = fields.get("contact_id"), fields.get("deal_id")
    if (contact_id is None) == (deal_id is None):
        raise FieldErrors({"contact_id": "Choose a contact or a deal"})
    if contact_id is not None and not _exists(conn, contacts, contact_id):
        raise FieldErrors({"contact_id": "Choose a contact or a deal"})
    if deal_id is not None and not _exists(conn, deals, deal_id):
        raise FieldErrors({"deal_id": "Choose a contact or a deal"})
    now = clock.now()
    values = {
        "type": fields.get("type") or "note",
        "contact_id": contact_id,
        "deal_id": deal_id,
        "description": fields["description"],
        "occurred_at": fields.get("occurred_at") or now,
        "follow_up_date": fields.get("follow_up_date"),
        "follow_up_done": bool(fields.get("follow_up_done")) and fields.get("follow_up_date") is not None,
    }
    return db.insert_row(conn, activities, **values, **_added(by))


def update_activity(conn: Connection, activity_id: int, fields: dict, by: str) -> None:
    """Edits an activity. Its contact or deal can't change, and removing the follow-up date clears done."""
    current = get_activity(conn, activity_id)
    for key in ("contact_id", "deal_id"):
        if key in fields and fields[key] != current[key]:
            raise FieldErrors({key: "The record an activity relates to can't be changed"})
    values = {k: v for k, v in fields.items() if k not in ("contact_id", "deal_id")}
    follow_up_date = values.get("follow_up_date", current["follow_up_date"])
    if follow_up_date is None:
        values["follow_up_done"] = False
    if values:
        conn.execute(update(activities).where(activities.c.id == activity_id).values(**values, **_changed(by)))


def counts(conn: Connection) -> dict[str, int]:
    """How many of each kind of record there are."""

    def n(table):
        return conn.execute(select(func.count()).select_from(table)).scalar_one()

    return {
        "organizations": n(organizations),
        "contacts": n(contacts),
        "deals": n(deals),
        "activities": n(activities),
    }


def exists_organization(conn: Connection, organization_id: int) -> bool:
    return _exists(conn, organizations, organization_id)


def exists_contact(conn: Connection, contact_id: int) -> bool:
    return _exists(conn, contacts, contact_id)


def exists_deal(conn: Connection, deal_id: int) -> bool:
    return _exists(conn, deals, deal_id)
