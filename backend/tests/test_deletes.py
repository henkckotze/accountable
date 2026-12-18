import pytest
from sqlalchemy import select

from backend import errors
from backend.rules import deletes
from backend.rules.stages import change_stage
from backend.tables import activities, contacts, deals, events
from backend.teammates import MAYA
from backend.tests import builders as b


def test_deleting_an_organization_keeps_its_contacts_and_deals_with_no_organization(conn):
    org_id = b.org(conn)
    c1 = b.contact(conn, organization_id=org_id)
    c2 = b.contact(conn, name="Dev Sharma", organization_id=org_id)
    d1 = b.deal(conn, c1, organization_id=org_id)

    impact = deletes.organization_impact(conn, org_id)
    assert (impact.contacts, impact.deals) == (2, 1)

    deletes.delete_organization(conn, org_id)
    assert b.get_contact(conn, c1).organization_id is None
    assert b.get_contact(conn, c2).organization_id is None
    assert b.get_deal(conn, d1).organization_id is None


def test_a_main_contact_cannot_be_deleted(conn):
    contact_id = b.contact(conn)
    d1 = b.deal(conn, contact_id, name="Brightline renewal")
    d2 = b.deal(conn, contact_id, name="Depot scanners")

    impact = deletes.contact_impact(conn, contact_id)
    assert impact.blocking_deals == [{"id": d1, "name": "Brightline renewal"}, {"id": d2, "name": "Depot scanners"}]

    with pytest.raises(errors.ContactBlocked) as blocked:
        deletes.delete_contact(conn, contact_id)
    assert [d["id"] for d in blocked.value.deals] == [d1, d2]
    assert b.get_contact(conn, contact_id) is not None


def test_deleting_another_contact_deletes_their_activities_and_customer_entries(conn):
    contact_id = b.contact(conn)
    other = b.contact(conn, name="Dev Sharma")
    deal_id = b.deal(conn, contact_id, stage="negotiation")
    change_stage(conn, deal_id, "won", by=MAYA.id)  # adds a "Became a customer" entry for contact_id
    b.activity(conn, contact_id=contact_id)
    b.activity(conn, contact_id=contact_id)
    kept = b.activity(conn, deal_id=deal_id)
    # Give the deal another main contact, then the contact can go.
    conn.execute(deals.update().where(deals.c.id == deal_id).values(main_contact_id=other))

    impact = deletes.contact_impact(conn, contact_id)
    assert (impact.activities, impact.blocking_deals) == (2, [])

    deletes.delete_contact(conn, contact_id)
    assert conn.execute(select(contacts.c.id).where(contacts.c.id == contact_id)).first() is None
    assert [r.id for r in conn.execute(select(activities.c.id))] == [kept]
    assert b.events_of(conn, kind="became_customer") == []
    assert len(b.events_of(conn, kind="stage_changed")) == 1


def test_deleting_a_deal_deletes_its_activities_and_stage_entries(conn):
    contact_id = b.contact(conn)
    deal_id = b.deal(conn, contact_id, stage="proposal")
    change_stage(conn, deal_id, "won", by=MAYA.id)
    b.activity(conn, deal_id=deal_id)
    b.activity(conn, deal_id=deal_id)
    b.activity(conn, deal_id=deal_id)
    on_contact = b.activity(conn, contact_id=contact_id)

    assert deletes.deal_impact(conn, deal_id).activities == 3

    deletes.delete_deal(conn, deal_id)
    assert [r.id for r in conn.execute(select(activities.c.id))] == [on_contact]
    assert b.events_of(conn, kind="stage_changed") == []
    # The customer entry belongs to the contact and keeps the deal's name.
    [became] = b.events_of(conn, kind="became_customer")
    assert became.deal_name == "Brightline renewal"


def test_a_record_with_no_activities_counts_zero(conn):
    contact_id = b.contact(conn)
    deal_id = b.deal(conn, contact_id)
    assert deletes.deal_impact(conn, deal_id).activities == 0
    assert deletes.contact_impact(conn, b.contact(conn, name="Ann")).activities == 0


def test_deleting_an_activity_deletes_only_it(conn):
    contact_id = b.contact(conn)
    a1 = b.activity(conn, contact_id=contact_id)
    a2 = b.activity(conn, contact_id=contact_id)
    deletes.delete_activity(conn, a1)
    assert [r.id for r in conn.execute(select(activities.c.id))] == [a2]
    assert b.get_contact(conn, contact_id) is not None


def test_missing_records_are_not_found(conn):
    with pytest.raises(errors.NotFound):
        deletes.delete_organization(conn, 999)
    with pytest.raises(errors.NotFound):
        deletes.delete_contact(conn, 999)
    with pytest.raises(errors.NotFound):
        deletes.delete_deal(conn, 999)
    with pytest.raises(errors.NotFound):
        deletes.delete_activity(conn, 999)
    with pytest.raises(errors.NotFound):
        deletes.deal_impact(conn, 999)


def test_events_table_is_left_clean_after_cascades(conn):
    contact_id = b.contact(conn)
    deal_id = b.deal(conn, contact_id)
    change_stage(conn, deal_id, "qualified", by=MAYA.id)
    deletes.delete_deal(conn, deal_id)
    assert conn.execute(select(events)).all() == []
