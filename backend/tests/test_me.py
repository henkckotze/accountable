"""You, the person signed in (common.md, Your menu): your name, which shows wherever you're shown
(criterion 3)."""

from backend.teammates import JORDAN, MAYA, SAM


def test_says_who_you_are(api):
    assert api.get("/me") == {"id": MAYA.id, "email": MAYA.email, "name": "Maya Ortiz"}


def test_a_teammate_with_no_name_has_none(api_as):
    assert api_as(JORDAN).get("/me") == {"id": JORDAN.id, "email": JORDAN.email, "name": None}


def test_a_name_can_be_set_and_changed_and_it_shows_on_what_you_added(api_as):
    jordan = api_as(JORDAN)
    org = jordan.org("Zephyr Analytics")
    assert org["created_by"] == {"id": JORDAN.id, "email": JORDAN.email, "name": None}

    assert jordan.patch("/me", {"name": "  Jordan Reyes  "}) == {
        "id": JORDAN.id,
        "email": JORDAN.email,
        "name": "Jordan Reyes",
    }
    assert jordan.get(f"/organizations/{org['id']}")["created_by"]["name"] == "Jordan Reyes"

    jordan.patch("/me", {"name": "Jo"})
    assert jordan.get("/me")["name"] == "Jo"
    assert jordan.get(f"/organizations/{org['id']}")["created_by"]["name"] == "Jo"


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


def test_a_person_sent_in_the_body_changes_nothing(api):
    api.patch("/me", {"name": "Maya Ortiz", "id": SAM.id, "email": "someone@else.example"})
    assert api.get("/me") == {"id": MAYA.id, "email": MAYA.email, "name": "Maya Ortiz"}
