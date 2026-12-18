from sqlalchemy import update

from backend.rules import timelines
from backend.rules.stages import change_stage
from backend.tables import deals
from backend.teammates import MAYA, SAM
from backend.tests import builders as b
from backend.tests.builders import ago


def _keys(entries):
    return [e["key"] for e in entries]


def test_newest_first(conn):
    contact_id = b.contact(conn)
    old = b.activity(conn, contact_id=contact_id, occurred_at=ago(days=3))
    new = b.activity(conn, contact_id=contact_id, occurred_at=ago(hours=1))
    middle = b.activity(conn, contact_id=contact_id, occurred_at=ago(days=1))
    entries, has_more = timelines.contact_timeline(conn, contact_id)
    assert _keys(entries) == [f"activity-{new}", f"activity-{middle}", f"activity-{old}"]
    assert has_more is False


def test_entries_at_the_same_time_are_ordered_by_newest_id(conn):
    contact_id = b.contact(conn)
    when = ago(hours=2)
    first = b.activity(conn, contact_id=contact_id, occurred_at=when)
    second = b.activity(conn, contact_id=contact_id, occurred_at=when)
    entries, _ = timelines.contact_timeline(conn, contact_id)
    assert _keys(entries) == [f"activity-{second}", f"activity-{first}"]


def test_a_deals_timeline_has_its_activities_and_stage_changes(conn):
    contact_id = b.contact(conn)
    deal_id = b.deal(conn, contact_id, stage="proposal")
    other_deal = b.deal(conn, contact_id, name="Other")
    call = b.activity(conn, deal_id=deal_id, type="call", occurred_at=ago(days=1))
    b.activity(conn, deal_id=other_deal, occurred_at=ago(days=1))
    b.activity(conn, contact_id=contact_id, occurred_at=ago(days=1))
    change_stage(conn, deal_id, "negotiation", by=MAYA.id)

    entries, _ = timelines.deal_timeline(conn, deal_id)
    assert [e["kind"] for e in entries] == ["stage_changed", "activity"]
    moved = entries[0]
    assert (moved["from_stage"], moved["to_stage"]) == ("proposal", "negotiation")
    assert entries[1]["activity"]["id"] == call
    assert entries[1]["activity"]["type"] == "call"


def test_a_contacts_timeline_has_their_activities_their_deals_entries_and_customer_entries(conn):
    sarah = b.contact(conn, name="Sarah Chen")
    dev = b.contact(conn, name="Dev Sharma")
    her_deal = b.deal(conn, sarah, name="Brightline renewal", stage="negotiation")
    his_deal = b.deal(conn, dev, name="Fleet tablets pilot")
    own = b.activity(conn, contact_id=sarah, occurred_at=ago(days=5))
    on_deal = b.activity(conn, deal_id=her_deal, occurred_at=ago(days=4))
    b.activity(conn, deal_id=his_deal, occurred_at=ago(days=3))
    b.activity(conn, contact_id=dev, occurred_at=ago(days=2))
    change_stage(conn, her_deal, "won", by=MAYA.id)

    entries, _ = timelines.contact_timeline(conn, sarah)
    assert [e["kind"] for e in entries] == ["stage_changed", "became_customer", "activity", "activity"]
    assert [e["activity"]["id"] for e in entries if e["kind"] == "activity"] == [on_deal, own]
    became = entries[1]
    assert became["deal_name"] == "Brightline renewal"
    assert became["contact"] == {"id": sarah, "name": "Sarah Chen"}
    assert became["deal"] is None


def test_changing_a_deals_main_contact_moves_its_entries_to_the_new_contact(conn):
    sarah = b.contact(conn, name="Sarah Chen")
    dev = b.contact(conn, name="Dev Sharma")
    deal_id = b.deal(conn, sarah)
    call = b.activity(conn, deal_id=deal_id, type="call")
    change_stage(conn, deal_id, "qualified", by=MAYA.id)

    assert len(timelines.contact_timeline(conn, sarah)[0]) == 2
    assert timelines.contact_timeline(conn, dev)[0] == []

    conn.execute(update(deals).where(deals.c.id == deal_id).values(main_contact_id=dev))
    assert timelines.contact_timeline(conn, sarah)[0] == []
    moved = timelines.contact_timeline(conn, dev)[0]
    assert {e["key"] for e in moved} >= {f"activity-{call}"}
    assert all(e["contact"] == {"id": dev, "name": "Dev Sharma"} for e in moved)


def test_an_organizations_timeline_has_its_contacts_and_deals_entries_each_once(conn):
    org_id = b.org(conn)
    other_org = b.org(conn, name="Northgate Logistics")
    sarah = b.contact(conn, name="Sarah Chen", organization_id=org_id)
    outsider = b.contact(conn, name="Marcus Webb", organization_id=other_org)
    # A deal of this organization whose main contact is also this organization's: its entries appear once.
    shared = b.deal(conn, sarah, name="Brightline renewal", organization_id=org_id)
    # A deal of this organization with an outside main contact.
    org_deal = b.deal(conn, outsider, name="Depot scanners", organization_id=org_id)
    # A deal of no organization whose main contact is this organization's: it's in her timeline, so it's here.
    hers = b.deal(conn, sarah, name="Home office kit")
    unrelated = b.deal(conn, outsider, name="Warehouse robotics", organization_id=other_org)

    a_contact = b.activity(conn, contact_id=sarah, occurred_at=ago(days=6))
    a_shared = b.activity(conn, deal_id=shared, occurred_at=ago(days=5))
    a_org_deal = b.activity(conn, deal_id=org_deal, occurred_at=ago(days=4))
    a_hers = b.activity(conn, deal_id=hers, occurred_at=ago(days=3))
    b.activity(conn, deal_id=unrelated, occurred_at=ago(days=2))
    b.activity(conn, contact_id=outsider, occurred_at=ago(days=1))

    entries, _ = timelines.organization_timeline(conn, org_id)
    assert _keys(entries) == [f"activity-{i}" for i in (a_hers, a_org_deal, a_shared, a_contact)]
    assert len(set(_keys(entries))) == len(entries)


def test_each_entry_says_which_deal_and_contact_it_belongs_to(conn):
    sarah = b.contact(conn, name="Sarah Chen")
    deal_id = b.deal(conn, sarah, name="Brightline renewal")
    b.activity(conn, deal_id=deal_id, occurred_at=ago(days=1))
    b.activity(conn, contact_id=sarah, occurred_at=ago(days=2))
    on_deal, on_contact = timelines.contact_timeline(conn, sarah)[0]
    assert on_deal["deal"] == {"id": deal_id, "name": "Brightline renewal"}
    assert on_deal["contact"] == {"id": sarah, "name": "Sarah Chen"}
    assert on_contact["deal"] is None
    assert on_contact["contact"] == {"id": sarah, "name": "Sarah Chen"}


def test_limit_offset_and_has_more(conn):
    contact_id = b.contact(conn)
    ids = [b.activity(conn, contact_id=contact_id, occurred_at=ago(minutes=60 - i)) for i in range(7)]
    newest_first = [f"activity-{i}" for i in reversed(ids)]

    page, has_more = timelines.contact_timeline(conn, contact_id, limit=3, offset=0)
    assert _keys(page) == newest_first[:3] and has_more is True
    page, has_more = timelines.contact_timeline(conn, contact_id, limit=3, offset=3)
    assert _keys(page) == newest_first[3:6] and has_more is True
    page, has_more = timelines.contact_timeline(conn, contact_id, limit=3, offset=6)
    assert _keys(page) == newest_first[6:] and has_more is False


def test_recent_entries_cover_every_kind(conn):
    sarah = b.contact(conn)
    deal_id = b.deal(conn, sarah, stage="negotiation")
    for i in range(12):
        b.activity(conn, contact_id=sarah, occurred_at=ago(days=10 + i))
    newest = b.activity(conn, deal_id=deal_id, type="email", occurred_at=ago(minutes=5))
    change_stage(conn, deal_id, "won", by=MAYA.id)
    recent = timelines.recent_entries(conn, 10)
    assert len(recent) == 10
    assert [e["kind"] for e in recent[:3]] == ["stage_changed", "became_customer", "activity"]
    assert recent[2]["activity"]["id"] == newest


def test_an_activity_entry_says_who_logged_it_and_an_app_entry_doesnt(conn):
    contact_id = b.contact(conn)
    deal_id = b.deal(conn, contact_id)
    b.activity(conn, deal_id=deal_id, by=SAM.id, occurred_at=b.ago(hours=1))
    change_stage(conn, deal_id, "qualified", by=MAYA.id)
    entries, _ = timelines.deal_timeline(conn, deal_id)
    assert [e["kind"] for e in entries] == ["stage_changed", "activity"]
    assert entries[1]["activity"]["created_by"] == {"id": SAM.id, "email": SAM.email, "name": "Sam Patel"}
    assert entries[0]["activity"] is None
