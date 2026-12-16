from fastapi.testclient import TestClient

from backend.tests.conftest import Api


def test_changes_survive_closing_and_starting_the_app_again(engine, make_app):
    with TestClient(make_app()) as client:
        api = Api(client)
        org = api.org("Harbourline Freight", website="harbourline.example")
        luis = api.contact("Luis Ortega", organization_id=org["id"])
        deal = api.deal(luis["id"], name="Dock scanner refresh", value=18_500)
        api.post(f"/deals/{deal['id']}/move", {"stage": "proposal", "index": 0}, status=200)
        api.activity(deal_id=deal["id"], type="call", description="Walked the dock with Luis")
        api.patch(f"/contacts/{luis['id']}", {"job_title": "Depot manager"})

    # A new app on the same database file, as after a restart.
    with TestClient(make_app()) as client:
        api = Api(client)
        assert [o["name"] for o in api.get("/organizations")] == ["Harbourline Freight"]
        assert api.get(f"/contacts/{luis['id']}")["job_title"] == "Depot manager"
        again = api.get(f"/deals/{deal['id']}")
        assert (again["stage"], again["probability"]) == ("proposal", 50)
        kinds = [e["kind"] for e in api.get(f"/deals/{deal['id']}/timeline")["entries"]]
        assert kinds == ["activity", "stage_changed"]
