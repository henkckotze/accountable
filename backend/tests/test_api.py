"""Each route answers with the right shape."""

from datetime import date, timedelta

from backend.teammates import MAYA
from backend.tests.conftest import TODAY, local_client

MAYA_SHOWN = {"id": MAYA.id, "email": MAYA.email, "name": "Maya Ortiz"}


def test_health(api):
    assert api.get("/health") == {"status": "ok"}


def test_organizations_list_with_computed_columns(api):
    org = api.org(website="brightline.example", industry="Logistics")
    empty = api.org("Quiet Ltd")
    sarah = api.contact(organization_id=org["id"])
    api.contact("Dev Sharma", organization_id=org["id"])
    api.deal(sarah["id"], organization_id=org["id"], value=10_000, stage="proposal")
    api.deal(sarah["id"], name="Depot scanners", organization_id=org["id"], value=5_000, stage="negotiation")
    api.deal(sarah["id"], name="Old win", organization_id=org["id"], value=99_000, stage="won")

    rows = {r["id"]: r for r in api.get("/organizations")}
    assert rows[org["id"]]["contact_count"] == 2
    assert rows[org["id"]]["open_deal_count"] == 2
    assert rows[org["id"]]["open_value"] == 15_000
    assert rows[org["id"]]["website"] == "https://brightline.example"
    assert rows[empty["id"]]["contact_count"] == 0
    assert rows[empty["id"]]["open_value"] == 0
    assert set(rows[org["id"]]) >= {"id", "name", "website", "industry", "notes", "created_at", "updated_at"}


def test_an_organizations_record_has_its_contacts_deals_and_figures(api):
    org = api.org()
    sarah = api.contact("Sarah Chen", organization_id=org["id"], job_title="Operations director")
    api.contact("Ann Avery", organization_id=org["id"])
    later = api.deal(
        sarah["id"],
        name="Later",
        organization_id=org["id"],
        value=10_000,
        stage="proposal",
        close_date=(TODAY + timedelta(days=40)).isoformat(),
    )
    sooner = api.deal(
        sarah["id"],
        name="Sooner",
        organization_id=org["id"],
        value=20_000,
        stage="new",
        close_date=(TODAY + timedelta(days=5)).isoformat(),
    )
    won = api.deal(sarah["id"], name="Won", organization_id=org["id"], value=30_000, stage="won")

    record = api.get(f"/organizations/{org['id']}")
    assert [c["name"] for c in record["contacts"]] == ["Ann Avery", "Sarah Chen"]
    assert [d["id"] for d in record["deals"]] == [sooner["id"], later["id"], won["id"]]
    assert record["open_value"] == 30_000
    assert record["expected_revenue"] == 10_000 * 0.5 + 20_000 * 0.1
    assert record["revenue_won"] == 30_000


def test_a_contact_has_their_organization_and_deals(api):
    org = api.org()
    sarah = api.contact(organization_id=org["id"], email="sarah@brightline.example", status="qualified")
    deal = api.deal(sarah["id"])
    listed = api.get("/contacts")
    assert listed[0]["organization"] == {"id": org["id"], "name": "Brightline Logistics"}
    record = api.get(f"/contacts/{sarah['id']}")
    assert record["organization"]["name"] == "Brightline Logistics"
    assert [d["id"] for d in record["deals"]] == [deal["id"]]
    assert record["status"] == "qualified"
    assert record["created_by"] == record["updated_by"] == MAYA_SHOWN
    assert "created_by" not in listed[0]


def test_a_deal_has_its_organization_and_main_contact(api):
    org = api.org()
    sarah = api.contact(organization_id=org["id"])
    deal = api.deal(sarah["id"], organization_id=org["id"])
    assert deal["organization"] == {"id": org["id"], "name": "Brightline Logistics"}
    assert deal["main_contact"] == {"id": sarah["id"], "name": "Sarah Chen"}
    assert deal["stage"] == "new" and deal["probability"] == 10 and deal["position"] == 0
    assert deal["close_date"] == (TODAY + timedelta(days=30)).isoformat()
    listed = api.get("/deals")
    assert listed[0]["main_contact"]["name"] == "Sarah Chen"
    assert api.get(f"/deals/{deal['id']}")["id"] == deal["id"]
    assert deal["created_by"] == deal["updated_by"] == MAYA_SHOWN
    assert "created_by" not in listed[0]


def test_a_deal_added_at_won_or_lost_closes_today(api):
    sarah = api.contact()
    assert api.deal(sarah["id"], stage="won")["close_date"] == TODAY.isoformat()
    assert api.deal(sarah["id"], stage="lost")["close_date"] == TODAY.isoformat()
    assert api.get(f"/contacts/{sarah['id']}")["status"] == "customer"


def test_times_are_sent_in_utc_ending_in_z(api):
    org = api.org()
    assert org["created_at"].endswith("Z")


def test_the_move_response(api):
    sarah = api.contact(status="lead")
    deal = api.deal(sarah["id"], stage="negotiation")
    moved = api.post(f"/deals/{deal['id']}/move", {"stage": "won", "index": 0}, status=200)
    assert moved["from_stage"] == "negotiation"
    assert moved["contact_became_customer"] is True
    assert moved["deal"]["stage"] == "won"
    assert moved["deal"]["close_date"] == TODAY.isoformat()
    assert moved["deal"]["main_contact"]["name"] == "Sarah Chen"


def test_timelines_answer_in_pages(api):
    sarah = api.contact()
    deal = api.deal(sarah["id"])
    for i in range(55):
        api.activity(contact_id=sarah["id"], description=f"Note {i}")
    api.activity(deal_id=deal["id"], type="call")

    first = api.get(f"/contacts/{sarah['id']}/timeline")
    assert len(first["entries"]) == 50 and first["has_more"] is True
    rest = api.get(f"/contacts/{sarah['id']}/timeline", offset=50)
    assert len(rest["entries"]) == 6 and rest["has_more"] is False
    assert api.get(f"/deals/{deal['id']}/timeline")["entries"][0]["activity"]["type"] == "call"
    assert api.get(f"/organizations/{api.org()['id']}/timeline") == {"entries": [], "has_more": False}
    entry = first["entries"][0]
    assert set(entry) == {
        "key",
        "kind",
        "id",
        "occurred_at",
        "deal",
        "contact",
        "activity",
        "from_stage",
        "to_stage",
        "deal_name",
    }


def test_delete_impacts(api):
    org = api.org()
    sarah = api.contact(organization_id=org["id"])
    ann = api.contact("Ann Avery", organization_id=org["id"])
    deal = api.deal(sarah["id"], organization_id=org["id"])
    api.activity(deal_id=deal["id"])
    api.activity(contact_id=ann["id"])

    assert api.get(f"/organizations/{org['id']}/delete-impact") == {"contacts": 2, "deals": 1}
    assert api.get(f"/contacts/{ann['id']}/delete-impact") == {"activities": 1, "blocking_deals": []}
    assert api.get(f"/contacts/{sarah['id']}/delete-impact") == {
        "activities": 0,
        "blocking_deals": [{"id": deal["id"], "name": "Brightline renewal"}],
    }
    assert api.get(f"/deals/{deal['id']}/delete-impact") == {"activities": 1}


def test_deletes_and_the_blocked_contact(api):
    org = api.org()
    sarah = api.contact(organization_id=org["id"])
    deal = api.deal(sarah["id"], organization_id=org["id"])
    blocked = api.delete(f"/contacts/{sarah['id']}", status=409)
    assert blocked["deals"] == [{"id": deal["id"], "name": "Brightline renewal"}]
    assert "main contact" in blocked["detail"]

    api.delete(f"/organizations/{org['id']}")
    assert api.get(f"/deals/{deal['id']}")["organization"] is None
    api.delete(f"/deals/{deal['id']}")
    api.delete(f"/contacts/{sarah['id']}")
    assert api.get("/contacts") == []


def test_activities_add_edit_and_delete(api):
    sarah = api.contact()
    activity = api.activity(contact_id=sarah["id"], type="call", follow_up_date=(TODAY + timedelta(days=2)).isoformat())
    assert activity["type"] == "call" and activity["follow_up_done"] is False
    done = api.patch(f"/activities/{activity['id']}", {"follow_up_done": True})
    assert done["follow_up_done"] is True
    api.delete(f"/activities/{activity['id']}")
    assert api.get(f"/contacts/{sarah['id']}/timeline")["entries"] == []


def test_the_dashboard_shape(api):
    sarah = api.contact()
    api.deal(sarah["id"], stage="proposal", value=12_345, probability=33)
    data = api.get("/dashboard")
    assert data["today"] == TODAY.isoformat()
    assert len(data["months"]) == 12
    assert set(data) == {
        "today",
        "months",
        "revenue_won",
        "won_count",
        "lost_count",
        "open_by_stage",
        "open_totals",
        "funnel",
        "follow_ups",
        "recent_activity",
    }
    assert data["open_totals"] == {"count": 1, "value": 12_345, "expected": 4073.85}


def test_missing_records_answer_404(api):
    for path in [
        "/organizations/999",
        "/contacts/999",
        "/deals/999",
        "/deals/999/timeline",
        "/contacts/999/timeline",
        "/organizations/999/timeline",
        "/deals/999/delete-impact",
        "/contacts/999/delete-impact",
        "/organizations/999/delete-impact",
    ]:
        assert api.get(path, status=404)["detail"].endswith("not found")
    assert api.get("/deals/999", status=404) == {"detail": "Deal not found"}
    api.patch("/deals/999", {"name": "x"}, status=404)
    api.delete("/activities/999", status=404)
    api.post("/deals/999/move", {"stage": "won", "index": 0}, status=404)


def test_the_test_route_exists_only_in_test_mode(engine, make_app):
    with local_client(make_app(test_mode=True)) as client:
        assert client.post("/api/test/reset", json={"dataset": "sample"}).status_code == 200
    with local_client(make_app(test_mode=False)) as client:
        assert client.post("/api/test/reset", json={"dataset": "sample"}).status_code in (404, 405)


def test_requests_addressed_to_another_host_are_refused(client):
    # A web page using DNS rebinding reaches the app under its own domain: it gets nothing.
    assert client.get("/api/contacts", headers={"Host": "attacker.example:8000"}).status_code == 400
    assert (
        client.post("/api/contacts", json={"name": "Mallory"}, headers={"Host": "attacker.example"}).status_code == 400
    )
    # The browser's own addresses, directly and through the frontend's proxy, are answered.
    for host in ("127.0.0.1:8000", "localhost:8000", "localhost:5173", "127.0.0.1:5180"):
        assert client.get("/api/health", headers={"Host": host}).status_code == 200, host
    assert client.get("/api/contacts").json() == []


def test_an_activity_sent_without_a_time_is_newer_than_a_stage_change_just_before_it(api):
    # Log activity leaves the time out when it wasn't changed, so the server times it to the second.
    sarah = api.contact()
    deal = api.deal(sarah["id"], stage="negotiation")
    api.post(f"/deals/{deal['id']}/move", {"stage": "won", "index": 0}, status=200)
    note = api.activity(deal_id=deal["id"], description="Signed the contract")
    entries = api.get(f"/deals/{deal['id']}/timeline")["entries"]
    assert [e["key"] for e in entries[:2]] == [f"activity-{note['id']}", entries[1]["key"]]
    assert entries[1]["kind"] == "stage_changed" and entries[1]["to_stage"] == "won"
    # An edit that leaves the time out keeps it, to the microsecond.
    edited = api.patch(f"/activities/{note['id']}", {"description": "Signed the contract for 85 units"})
    assert edited["occurred_at"] == note["occurred_at"]


def test_a_date_far_ahead_is_still_a_date(api):
    sarah = api.contact()
    deal = api.deal(sarah["id"], close_date="2030-06-30")
    assert date.fromisoformat(deal["close_date"]) == date(2030, 6, 30)
