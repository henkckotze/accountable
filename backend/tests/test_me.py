"""You, the person signed in (common.md, Your menu): your name, which shows wherever you're shown
(criterion 3), and your role (RBAC.md)."""

import pytest

from backend import db
from backend.teammates import JORDAN, MAYA, PRIYA, SAM, TEAMMATES
from backend.tests import builders as b


def _me(teammate, **over) -> dict:
    return {"id": teammate.id, "email": teammate.email, "name": teammate.name, "role": teammate.role, **over}


def test_says_who_you_are(api):
    assert api.get("/me") == {"id": MAYA.id, "email": MAYA.email, "name": "Maya Ortiz", "role": "admin"}


@pytest.mark.parametrize("teammate", TEAMMATES, ids=lambda t: t.email)
def test_says_your_role(api_as, teammate):
    assert api_as(teammate).get("/me") == _me(teammate)


def test_a_teammate_with_no_name_has_none(api_as):
    assert api_as(JORDAN).get("/me") == _me(JORDAN, name=None)


@pytest.mark.parametrize("teammate", [MAYA, SAM, PRIYA], ids=lambda t: t.role)
def test_every_role_can_set_their_own_name(api_as, teammate):
    assert api_as(teammate).patch("/me", {"name": "A New Name"}) == _me(teammate, name="A New Name")


def test_a_name_can_be_set_and_changed_and_it_shows_on_what_you_added(api, api_as, engine):
    with db.write(engine) as conn:
        org_id = b.org(conn, "Zephyr Analytics", by=JORDAN.id)
    jordan = api_as(JORDAN)
    assert jordan.get(f"/organizations/{org_id}")["created_by"] == {
        "id": JORDAN.id,
        "email": JORDAN.email,
        "name": None,
    }

    assert jordan.patch("/me", {"name": "  Jordan Reyes  "}) == _me(JORDAN, name="Jordan Reyes")
    assert api.get(f"/organizations/{org_id}")["created_by"]["name"] == "Jordan Reyes"

    jordan.patch("/me", {"name": "Jo"})
    assert jordan.get("/me")["name"] == "Jo"
    assert api.get(f"/organizations/{org_id}")["created_by"]["name"] == "Jo"


def test_setting_your_name_changes_only_yours(api, api_as):
    api.patch("/me", {"name": "Maya O."})
    assert api_as(SAM).get("/me")["name"] == "Sam Patel"
    assert api.get("/me")["name"] == "Maya O."


def test_an_empty_name_is_refused(api):
    for name in ["", "   ", None]:
        assert api.patch("/me", {"name": name}, status=422) == {"errors": {"name": "Enter your name"}}
    assert api.patch("/me", {}, status=422) == {"errors": {"name": "Enter your name"}}
    assert api.get("/me")["name"] == "Maya Ortiz"


def test_a_name_of_200_characters_is_kept_and_201_is_refused(api):
    assert api.patch("/me", {"name": "M" * 200})["name"] == "M" * 200
    assert api.patch("/me", {"name": "M" * 201}, status=422) == {"errors": {"name": "Use 200 characters or fewer"}}
    assert api.get("/me")["name"] == "M" * 200


def test_the_name_is_text(api):
    assert api.patch("/me", {"name": 42}, status=422) == {"errors": {"name": "Enter your name"}}


def test_a_person_or_role_sent_in_the_body_changes_nothing(api_as):
    priya = api_as(PRIYA)
    priya.patch("/me", {"name": "Priya Nair", "id": SAM.id, "email": "someone@else.example", "role": "admin"})
    assert priya.get("/me") == _me(PRIYA)
