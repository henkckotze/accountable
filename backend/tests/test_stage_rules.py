"""The stage-change rules (spec 3), rule by rule, on the rules functions themselves.

The same rules through the edit and move routes are checked at the end of test_api.py.
"""

from datetime import date

from backend.rules.stages import StageChange, apply_new_deal_rules, change_stage
from backend.teammates import MAYA, SAM
from backend.tests import builders as b
from backend.tests.conftest import TODAY


def test_a_stage_change_adds_a_moved_from_entry(conn):
    deal_id = b.deal(conn, b.contact(conn), stage="proposal")
    change = change_stage(conn, deal_id, "negotiation", by=MAYA.id)
    assert change == StageChange(from_stage="proposal", to_stage="negotiation", contact_became_customer=False)
    [event] = b.events_of(conn, deal_id=deal_id)
    assert (event.kind, event.from_stage, event.to_stage) == ("stage_changed", "proposal", "negotiation")


def test_the_probability_becomes_the_usual_one(conn):
    deal_id = b.deal(conn, b.contact(conn), stage="new", probability=40)
    change_stage(conn, deal_id, "proposal", by=MAYA.id)
    assert b.get_deal(conn, deal_id).probability == 50


def test_a_probability_in_the_same_save_is_kept(conn):
    deal_id = b.deal(conn, b.contact(conn), stage="new")
    change_stage(conn, deal_id, "proposal", probability=65, by=MAYA.id)
    assert b.get_deal(conn, deal_id).probability == 65


def test_moving_to_won_sets_today_and_makes_the_contact_a_customer(conn):
    contact_id = b.contact(conn, status="qualified")
    deal_id = b.deal(conn, contact_id, name="Brightline renewal", stage="negotiation", close_date=date(2027, 2, 1))
    change = change_stage(conn, deal_id, "won", by=MAYA.id)
    deal = b.get_deal(conn, deal_id)
    assert deal.close_date == TODAY
    assert deal.probability == 100
    assert b.get_contact(conn, contact_id).status == "customer"
    assert change == StageChange(from_stage="negotiation", to_stage="won", contact_became_customer=True)
    [became] = b.events_of(conn, kind="became_customer")
    assert became.contact_id == contact_id
    assert became.deal_id is None
    assert became.deal_name == "Brightline renewal"


def test_a_contact_already_a_customer_gets_no_new_entry(conn):
    contact_id = b.contact(conn, status="customer")
    deal_id = b.deal(conn, contact_id, stage="proposal")
    change = change_stage(conn, deal_id, "won", by=MAYA.id)
    assert change == StageChange(from_stage="proposal", to_stage="won", contact_became_customer=False)
    assert b.events_of(conn, kind="became_customer") == []


def test_moving_to_lost_sets_today(conn):
    contact_id = b.contact(conn, status="qualified")
    deal_id = b.deal(conn, contact_id, stage="qualified", close_date=date(2027, 3, 1))
    change_stage(conn, deal_id, "lost", by=MAYA.id)
    deal = b.get_deal(conn, deal_id)
    assert deal.close_date == TODAY
    assert deal.probability == 0
    assert b.get_contact(conn, contact_id).status == "qualified"


def test_won_or_lost_with_a_close_date_in_the_same_save_keeps_it(conn):
    contact_id = b.contact(conn)
    won_id = b.deal(conn, contact_id, stage="negotiation")
    lost_id = b.deal(conn, contact_id, stage="proposal")
    change_stage(conn, won_id, "won", by=MAYA.id, close_date=date(2026, 12, 10))
    change_stage(conn, lost_id, "lost", by=MAYA.id, close_date=date(2026, 12, 1))
    assert b.get_deal(conn, won_id).close_date == date(2026, 12, 10)
    assert b.get_deal(conn, lost_id).close_date == date(2026, 12, 1)


def test_moving_out_of_won_keeps_the_close_date_and_the_contacts_status(conn):
    contact_id = b.contact(conn, status="customer")
    deal_id = b.deal(conn, contact_id, stage="won", close_date=date(2026, 11, 3))
    change = change_stage(conn, deal_id, "proposal", by=MAYA.id)
    deal = b.get_deal(conn, deal_id)
    assert deal.close_date == date(2026, 11, 3)
    assert deal.probability == 50
    assert b.get_contact(conn, contact_id).status == "customer"
    assert change == StageChange(from_stage="won", to_stage="proposal", contact_became_customer=False)
    assert [e.kind for e in b.events_of(conn)] == ["stage_changed"]


def test_moving_out_of_lost_keeps_the_close_date(conn):
    deal_id = b.deal(conn, b.contact(conn), stage="lost", close_date=date(2026, 10, 1))
    change_stage(conn, deal_id, "new", by=MAYA.id)
    assert b.get_deal(conn, deal_id).close_date == date(2026, 10, 1)
    assert b.get_deal(conn, deal_id).probability == 10


def test_saving_the_same_stage_adds_nothing(conn):
    deal_id = b.deal(conn, b.contact(conn), stage="proposal", probability=60)
    assert change_stage(conn, deal_id, "proposal", by=MAYA.id) is None
    assert b.events_of(conn) == []
    assert b.get_deal(conn, deal_id).probability == 60


def test_on_a_win_the_stage_change_reads_as_newer_than_the_customer_entry(conn):
    deal_id = b.deal(conn, b.contact(conn), stage="negotiation")
    change_stage(conn, deal_id, "won", by=MAYA.id)
    became, moved = b.events_of(conn)
    assert (became.kind, moved.kind) == ("became_customer", "stage_changed")
    assert became.occurred_at == moved.occurred_at
    assert moved.id > became.id


def test_a_deal_created_at_won_makes_its_contact_a_customer_without_a_moved_entry(conn):
    contact_id = b.contact(conn, status="lead")
    deal_id = b.deal(conn, contact_id, name="Walk-in order", stage="won", close_date=TODAY)
    assert apply_new_deal_rules(conn, deal_id, by=MAYA.id) is True
    assert b.get_contact(conn, contact_id).status == "customer"
    [event] = b.events_of(conn)
    assert (event.kind, event.deal_name) == ("became_customer", "Walk-in order")


def test_a_deal_created_at_an_open_stage_or_lost_changes_nothing(conn):
    contact_id = b.contact(conn, status="lead")
    for stage in ("new", "negotiation", "lost"):
        assert apply_new_deal_rules(conn, b.deal(conn, contact_id, stage=stage), by=MAYA.id) is False
    assert b.get_contact(conn, contact_id).status == "lead"
    assert b.events_of(conn) == []


# ---------- The same rules through the edit route and the move route ----------


def _timeline_kinds(api, deal_id):
    return [e["kind"] for e in api.get(f"/deals/{deal_id}/timeline")["entries"]]


def test_the_edit_route_applies_the_stage_rules(api):
    sarah = api.contact(status="lead")
    deal = api.deal(sarah["id"], stage="negotiation", close_date="2027-02-01")
    won = api.patch(f"/deals/{deal['id']}", {"stage": "won"})
    assert (won["probability"], won["close_date"]) == (100, TODAY.isoformat())
    assert api.get(f"/contacts/{sarah['id']}")["status"] == "customer"
    assert _timeline_kinds(api, deal["id"]) == ["stage_changed"]

    reopened = api.patch(f"/deals/{deal['id']}", {"stage": "proposal"})
    assert (reopened["probability"], reopened["close_date"]) == (50, TODAY.isoformat())
    assert api.get(f"/contacts/{sarah['id']}")["status"] == "customer"


def test_the_edit_route_keeps_a_probability_and_close_date_sent_with_the_stage(api):
    sarah = api.contact()
    deal = api.deal(sarah["id"], stage="proposal")
    saved = api.patch(f"/deals/{deal['id']}", {"stage": "won", "probability": 95, "close_date": "2026-12-10"})
    assert (saved["probability"], saved["close_date"]) == (95, "2026-12-10")


def test_a_hand_set_probability_stays_through_edits_that_keep_the_stage(api):
    sarah = api.contact()
    deal = api.deal(sarah["id"], stage="proposal")
    api.patch(f"/deals/{deal['id']}", {"probability": 65})
    edited = api.patch(f"/deals/{deal['id']}", {"name": "Renamed", "value": 70_000, "stage": "proposal"})
    assert edited["probability"] == 65
    assert _timeline_kinds(api, deal["id"]) == []


def test_a_stage_changed_in_the_edit_form_goes_to_the_top_of_its_column(api):
    sarah = api.contact()
    first = api.deal(sarah["id"], name="First", stage="qualified")
    second = api.deal(sarah["id"], name="Second", stage="qualified")
    mover = api.deal(sarah["id"], name="Mover", stage="new")
    api.patch(f"/deals/{mover['id']}", {"stage": "qualified"})
    column = sorted((d for d in api.get("/deals") if d["stage"] == "qualified"), key=lambda d: d["position"])
    assert [d["id"] for d in column] == [mover["id"], second["id"], first["id"]]
    assert [d["position"] for d in column] == [0, 1, 2]


def test_the_move_route_applies_the_stage_rules(api):
    sarah = api.contact(status="qualified")
    deal = api.deal(sarah["id"], stage="qualified", close_date="2027-03-01")
    lost = api.post(f"/deals/{deal['id']}/move", {"stage": "lost", "index": 0}, status=200)
    assert (lost["deal"]["probability"], lost["deal"]["close_date"]) == (0, TODAY.isoformat())
    assert lost["contact_became_customer"] is False
    assert api.get(f"/contacts/{sarah['id']}")["status"] == "qualified"

    won = api.post(f"/deals/{deal['id']}/move", {"stage": "won", "index": 0}, status=200)
    assert won["contact_became_customer"] is True
    assert _timeline_kinds(api, deal["id"]) == ["stage_changed", "stage_changed"]


def test_a_move_within_a_column_adds_no_entry_and_keeps_the_probability(api):
    sarah = api.contact()
    a = api.deal(sarah["id"], name="A", stage="proposal", probability=65)
    api.deal(sarah["id"], name="B", stage="proposal")
    moved = api.post(f"/deals/{a['id']}/move", {"stage": "proposal", "index": 1}, status=200)
    assert moved["deal"]["probability"] == 65
    assert moved["deal"]["position"] == 1
    assert moved["from_stage"] == "proposal"
    assert _timeline_kinds(api, a["id"]) == []


def test_a_stage_change_is_a_change_by_the_person_making_it(conn):
    contact_id = b.contact(conn, by=MAYA.id)
    deal_id = b.deal(conn, contact_id, stage="negotiation", by=MAYA.id)
    change_stage(conn, deal_id, "won", by=SAM.id)
    assert (b.get_deal(conn, deal_id).created_by, b.get_deal(conn, deal_id).updated_by) == (MAYA.id, SAM.id)
    contact = b.get_contact(conn, contact_id)
    assert (contact.status, contact.created_by, contact.updated_by) == ("customer", MAYA.id, SAM.id)
