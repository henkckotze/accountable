"""Each field rule in spec 2 returns 422 with the message the form shows (spec 5.8)."""

from datetime import timedelta

import pytest

from backend import clock
from backend.tests.conftest import TODAY


def _errors(api, method, path, body):
    response = getattr(api.client, method)(f"/api{path}", json=body)
    assert response.status_code == 422, response.text
    return response.json()["errors"]


def test_a_missing_name(api):
    assert _errors(api, "post", "/organizations", {}) == {"name": "Enter a name"}
    assert _errors(api, "post", "/organizations", {"name": "   "}) == {"name": "Enter a name"}
    assert _errors(api, "post", "/contacts", {"name": None}) == {"name": "Enter a name"}
    org = api.org()
    assert _errors(api, "patch", f"/organizations/{org['id']}", {"name": ""}) == {"name": "Enter a name"}


def test_names_over_200_characters(api):
    assert _errors(api, "post", "/organizations", {"name": "x" * 201}) == {"name": "Use 200 characters or fewer"}
    assert api.org("x" * 200)["name"] == "x" * 200
    assert _errors(api, "post", "/contacts", {"name": "Ann", "job_title": "y" * 201}) == {
        "job_title": "Use 200 characters or fewer"
    }


def test_a_bad_email(api):
    for bad in ["sarah", "sarah@", "sarah@brightline", "sa rah@x.example"]:
        assert _errors(api, "post", "/contacts", {"name": "Sarah", "email": bad}) == {
            "email": "Enter a valid email address"
        }
    assert api.contact(email="sarah.chen@brightline.example")["email"] == "sarah.chen@brightline.example"
    assert api.contact(email="  ")["email"] is None


@pytest.mark.parametrize(
    "value, message",
    [
        (-1, "Enter a value of $0 or more"),
        (None, "Enter a value of $0 or more"),
        ("lots", "Enter a value of $0 or more"),
        (1_000_000_000, "Enter a value of $999,999,999 or less"),
        (12.5, "Enter a value in whole dollars"),
    ],
)
def test_bad_values(api, value, message):
    sarah = api.contact()
    body = {"name": "Deal", "main_contact_id": sarah["id"], "value": value}
    assert _errors(api, "post", "/deals", body) == {"value": message}


def test_values_at_the_limits_are_fine(api):
    sarah = api.contact()
    assert api.deal(sarah["id"], value=0)["value"] == 0
    assert api.deal(sarah["id"], value=999_999_999)["value"] == 999_999_999


@pytest.mark.parametrize("probability", [-1, 101, 50.5, "high"])
def test_a_probability_outside_0_to_100(api, probability):
    sarah = api.contact()
    body = {"name": "Deal", "main_contact_id": sarah["id"], "value": 1, "probability": probability}
    assert _errors(api, "post", "/deals", body) == {"probability": "Enter a probability from 0% to 100%"}


def test_an_unknown_stage_or_status(api):
    sarah = api.contact()
    assert _errors(api, "post", "/deals", {"name": "D", "main_contact_id": sarah["id"], "value": 1,
                                           "stage": "pending"}) == {"stage": "Choose a stage"}
    assert _errors(api, "post", "/contacts", {"name": "Ann", "status": "vip"}) == {"status": "Choose a status"}
    deal = api.deal(sarah["id"])
    assert _errors(api, "post", f"/deals/{deal['id']}/move", {"stage": "done", "index": 0}) == {
        "stage": "Choose a stage"
    }


def test_no_main_contact(api):
    assert _errors(api, "post", "/deals", {"name": "D", "value": 1}) == {"main_contact_id": "Choose a main contact"}
    assert _errors(api, "post", "/deals", {"name": "D", "value": 1, "main_contact_id": 999}) == {
        "main_contact_id": "Choose a main contact"
    }
    deal = api.deal(api.contact()["id"])
    assert _errors(api, "patch", f"/deals/{deal['id']}", {"main_contact_id": None}) == {
        "main_contact_id": "Choose a main contact"
    }


def test_an_organization_that_does_not_exist(api):
    assert _errors(api, "post", "/contacts", {"name": "Ann", "organization_id": 999}) == {
        "organization_id": "Choose an organization"
    }


def test_a_description_over_5000_characters(api):
    sarah = api.contact()
    assert _errors(api, "post", "/activities", {"contact_id": sarah["id"], "description": "x" * 5001}) == {
        "description": "Use 5,000 characters or fewer"
    }
    assert _errors(api, "post", "/activities", {"contact_id": sarah["id"], "description": " "}) == {
        "description": "Enter a description"
    }
    assert _errors(api, "post", "/organizations", {"name": "A", "notes": "n" * 5001}) == {
        "notes": "Use 5,000 characters or fewer"
    }


def test_an_activity_in_the_future(api):
    sarah = api.contact()
    future = (clock.now() + timedelta(minutes=5)).isoformat()
    assert _errors(api, "post", "/activities", {"contact_id": sarah["id"], "description": "Call",
                                                "occurred_at": future}) == {
        "occurred_at": "The time can't be in the future"
    }
    # A browser clock a few seconds ahead is allowed.
    nearly_now = (clock.now() + timedelta(seconds=20)).isoformat()
    assert api.activity(contact_id=sarah["id"], occurred_at=nearly_now)["id"]


def test_an_activity_needs_one_contact_or_deal(api):
    sarah = api.contact()
    deal = api.deal(sarah["id"])
    assert _errors(api, "post", "/activities", {"description": "x"}) == {"contact_id": "Choose a contact or a deal"}
    assert _errors(api, "post", "/activities", {"description": "x", "contact_id": sarah["id"],
                                                "deal_id": deal["id"]}) == {"contact_id": "Choose a contact or a deal"}


def test_an_activitys_record_cannot_be_changed(api):
    sarah = api.contact()
    other = api.contact("Dev Sharma")
    deal = api.deal(sarah["id"])
    activity = api.activity(contact_id=sarah["id"])
    assert _errors(api, "patch", f"/activities/{activity['id']}", {"contact_id": other["id"]}) == {
        "contact_id": "The record an activity relates to can't be changed"
    }
    assert _errors(api, "patch", f"/activities/{activity['id']}", {"deal_id": deal["id"]}) == {
        "deal_id": "The record an activity relates to can't be changed"
    }
    # Sending the same record back is fine.
    assert api.patch(f"/activities/{activity['id']}", {"contact_id": sarah["id"], "description": "Edited"})[
        "description"
    ] == "Edited"


def test_https_is_added_to_a_website_without_it(api):
    assert api.org(website="harbourline.example")["website"] == "https://harbourline.example"
    assert api.org(website="http://old.example")["website"] == "http://old.example"
    assert api.org(website="https://new.example/about")["website"] == "https://new.example/about"


def test_removing_a_follow_up_date_clears_done(api):
    sarah = api.contact()
    activity = api.activity(contact_id=sarah["id"], follow_up_date=TODAY.isoformat(), follow_up_done=True)
    assert activity["follow_up_done"] is True
    cleared = api.patch(f"/activities/{activity['id']}", {"follow_up_date": None})
    assert cleared["follow_up_date"] is None and cleared["follow_up_done"] is False
    # Done means nothing without a follow-up date.
    again = api.patch(f"/activities/{activity['id']}", {"follow_up_done": True})
    assert again["follow_up_done"] is False


def test_several_problems_come_back_together(api):
    errors = _errors(api, "post", "/deals", {"name": "", "value": -5, "probability": 120})
    assert errors == {
        "name": "Enter a name",
        "main_contact_id": "Choose a main contact",
        "value": "Enter a value of $0 or more",
        "probability": "Enter a probability from 0% to 100%",
    }


def test_a_body_that_is_not_json(api):
    response = api.client.post("/api/organizations", content=b"{not json", headers={"content-type": "application/json"})
    assert response.status_code == 422
    assert "errors" in response.json()
