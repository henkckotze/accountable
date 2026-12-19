"""Who added and changed a record (common.md): the server takes the person from their token, and only
real changes set who last changed a record and when (criterion 3)."""

import time

import pytest
from sqlalchemy import select

from backend import db
from backend.tables import activities, contacts, deals, organizations
from backend.teammates import JORDAN, MAYA, SAM
from backend.tests import builders as b
from backend.tests.conftest import TODAY

WHO = {"created_by", "updated_by"}


def _person(teammate) -> dict:
    return {"id": teammate.id, "email": teammate.email, "name": teammate.name}


def _who(engine, table, record_id) -> tuple[str | None, str | None]:
    with db.read(engine) as conn:
        row = conn.execute(select(table.c.created_by, table.c.updated_by).where(table.c.id == record_id)).one()
    return row.created_by, row.updated_by


@pytest.fixture
def sam(api_as):
    return api_as(SAM)


def _later():
    time.sleep(0.002)  # so a change's time is after the time the record was added


@pytest.mark.parametrize("kind", ["organizations", "contacts", "deals"])
def test_adding_sets_both_to_the_person_adding_it(api, kind):
    contact = api.contact("Ann Avery")
    record = {
        "organizations": lambda: api.org(),
        "contacts": lambda: contact,
        "deals": lambda: api.deal(contact["id"]),
    }[kind]()
    assert record["created_by"] == record["updated_by"] == _person(MAYA)
    assert record["created_at"] == record["updated_at"]
    assert api.get(f"/{kind}/{record['id']}")["created_by"] == _person(MAYA)


@pytest.mark.parametrize(
    ("kind", "change"),
    [("organizations", {"industry": "Retail"}), ("contacts", {"job_title": "Buyer"}), ("deals", {"value": 99})],
)
def test_saving_the_form_sets_who_last_changed_it_and_when(api, sam, kind, change):
    contact = api.contact("Ann Avery")
    record = {"organizations": api.org, "contacts": lambda: contact, "deals": lambda: api.deal(contact["id"])}[kind]()
    _later()
    changed = sam.patch(f"/{kind}/{record['id']}", change)
    assert changed["created_by"] == _person(MAYA)
    assert changed["updated_by"] == _person(SAM)
    assert changed["updated_at"] > changed["created_at"]


def test_moving_a_deal_is_a_change_but_renumbering_the_others_isnt(api, sam):
    ann = api.contact("Ann Avery")
    first, second, third = (api.deal(ann["id"], name=f"Deal {n}") for n in (1, 2, 3))
    _later()
    sam.post(f"/deals/{first['id']}/move", {"stage": "new", "index": 2}, status=200)
    assert api.get(f"/deals/{first['id']}")["updated_by"] == _person(SAM)
    for untouched in (second, third):
        again = api.get(f"/deals/{untouched['id']}")
        assert again["updated_by"] == _person(MAYA)
        assert again["updated_at"] == untouched["updated_at"]

    sam.post(f"/deals/{second['id']}/move", {"stage": "proposal", "index": 0}, status=200)
    assert api.get(f"/deals/{second['id']}")["updated_by"] == _person(SAM)
    assert api.get(f"/deals/{third['id']}")["updated_by"] == _person(MAYA)


def test_marking_a_follow_up_done_or_not_done_is_a_change(api, sam, engine):
    ann = api.contact("Ann Avery")
    activity = api.activity(contact_id=ann["id"], follow_up_date=TODAY.isoformat())
    assert _who(engine, activities, activity["id"]) == (MAYA.id, MAYA.id)
    sam.patch(f"/activities/{activity['id']}", {"follow_up_done": True})
    assert _who(engine, activities, activity["id"]) == (MAYA.id, SAM.id)
    api.patch(f"/activities/{activity['id']}", {"follow_up_done": False})
    assert _who(engine, activities, activity["id"]) == (MAYA.id, MAYA.id)


def test_a_win_that_makes_the_contact_a_customer_is_their_change_too(api, sam):
    ann = api.contact("Ann Avery")
    deal = api.deal(ann["id"], stage="negotiation")
    _later()
    sam.post(f"/deals/{deal['id']}/move", {"stage": "won", "index": 0}, status=200)
    contact = api.get(f"/contacts/{ann['id']}")
    assert contact["status"] == "customer"
    assert contact["created_by"] == _person(MAYA)
    assert contact["updated_by"] == _person(SAM)
    assert contact["updated_at"] > contact["created_at"]


def test_a_deal_added_at_won_makes_the_contact_the_adders_change(api, sam):
    ann = api.contact("Ann Avery")
    sam.deal(ann["id"], stage="won")
    assert api.get(f"/contacts/{ann['id']}")["updated_by"] == _person(SAM)


def test_links_cleared_by_a_delete_change_nothing(api, sam):
    org = api.org()
    ann = api.contact("Ann Avery", organization_id=org["id"])
    deal = api.deal(ann["id"], organization_id=org["id"])
    _later()
    sam.delete(f"/organizations/{org['id']}")
    contact, kept = api.get(f"/contacts/{ann['id']}"), api.get(f"/deals/{deal['id']}")
    assert contact["organization"] is None and kept["organization"] is None
    assert (contact["updated_by"], contact["updated_at"]) == (_person(MAYA), ann["updated_at"])
    assert (kept["updated_by"], kept["updated_at"]) == (_person(MAYA), deal["updated_at"])


def test_a_person_sent_in_the_request_changes_nothing(api, engine):
    claimed = {"created_by": SAM.id, "updated_by": SAM.id}
    org = api.post(f"/organizations?created_by={SAM.id}", {"name": "Brightline", **claimed})
    assert org["created_by"] == org["updated_by"] == _person(MAYA)
    ann = api.contact("Ann Avery", **claimed)
    api.patch(f"/contacts/{ann['id']}", {"job_title": "Buyer", **claimed})
    activity = api.activity(contact_id=ann["id"], **claimed)
    assert _who(engine, contacts, ann["id"]) == (MAYA.id, MAYA.id)
    assert _who(engine, activities, activity["id"]) == (MAYA.id, MAYA.id)


def test_lists_leave_out_who_added(api):
    org_id = api.org()["id"]
    ann = api.contact("Ann Avery", organization_id=org_id)
    api.deal(ann["id"], organization_id=org_id)
    for kind in ("organizations", "contacts", "deals"):
        assert not WHO & set(api.get(f"/{kind}")[0])
    org = api.get(f"/organizations/{org_id}")
    assert not WHO & set(org["contacts"][0]) and not WHO & set(org["deals"][0])


def test_activity_entries_say_who_logged_them(api, sam):
    ann = api.contact("Ann Avery")
    deal = api.deal(ann["id"])
    sam.activity(deal_id=deal["id"], description="Called Ann")
    sam.post(f"/deals/{deal['id']}/move", {"stage": "qualified", "index": 0}, status=200)
    entries = api.get(f"/deals/{deal['id']}/timeline")["entries"]
    logged = next(e for e in entries if e["kind"] == "activity")
    assert logged["activity"]["created_by"] == _person(SAM)
    recent = api.get("/dashboard")["recent_activity"]
    assert next(e for e in recent if e["kind"] == "activity")["activity"]["created_by"] == _person(SAM)


def test_a_person_with_no_name_has_name_null(api, engine):
    with db.write(engine) as conn:
        org_id = b.org(conn, "Zephyr Analytics", by=JORDAN.id)
    record = api.get(f"/organizations/{org_id}")
    assert record["created_by"] == {"id": JORDAN.id, "email": JORDAN.email, "name": None}


def test_records_from_before_sign_in_have_no_one_recorded(api, engine):
    with db.write(engine) as conn:
        org_id = b.org(conn, "Older Ltd")
        contact_id = b.contact(conn, "Older Contact", organization_id=org_id)
        deal_id = b.deal(conn, contact_id)
        b.activity(conn, deal_id=deal_id)
    for path in (f"/organizations/{org_id}", f"/contacts/{contact_id}", f"/deals/{deal_id}"):
        record = api.get(path)
        assert record["created_by"] is None and record["updated_by"] is None
    entry = api.get(f"/deals/{deal_id}/timeline")["entries"][0]
    assert entry["activity"]["created_by"] is None


def test_builders_can_record_who_added_a_record(engine):
    with db.write(engine) as conn:
        org_id = b.org(conn, by=SAM.id)
        contact_id = b.contact(conn, by=SAM.id)
        deal_id = b.deal(conn, contact_id, by=SAM.id)
    assert _who(engine, organizations, org_id) == (SAM.id, SAM.id)
    assert _who(engine, deals, deal_id) == (SAM.id, SAM.id)
