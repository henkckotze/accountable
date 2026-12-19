"""The Users page's API and who gets which role (RBAC.md): adding people, first sign-ins, changing roles,
deleting people, and keeping an admin."""

from datetime import timedelta

import pytest
from sqlalchemy import select, update

from backend import clock, db
from backend.tables import pending_users, users
from backend.teammates import JORDAN, MAYA, PRIYA, SAM, TEAMMATES
from backend.tests.conftest import client_for

ALEX_ID = "7d3b8f8e-5a3c-4c1e-9f5e-2b6a1c0d9e11"
ONLY_ADMIN = "You're the only admin, so you can't change your own role."


def _listed(api) -> dict[str, dict]:
    return {user["email"]: user for user in api.get("/users")}


def _first_request(app, email: str, user_id: str = ALEX_ID) -> dict:
    response = client_for(app, user_id, email).get("/api/me")
    assert response.status_code == 200, response.text
    return response.json()


def _pending(engine) -> list[tuple[str, str]]:
    with db.read(engine) as conn:
        return [(row.email, row.role) for row in conn.execute(select(pending_users))]


# ---------- The list ----------


def test_lists_everyone_a_to_z_by_name_or_email(api):
    api.post("/users", {"email": "zoe@example.com", "role": "read_write"})
    api.post("/users", {"email": "abe@example.com", "role": "admin"})
    listed = api.get("/users")
    # Jordan has no name, so jordan@accountable.example sorts as "jordan".
    assert [user["name"] or user["email"] for user in listed] == [
        "abe@example.com",
        "jordan@accountable.example",
        "Maya Ortiz",
        "Priya Nair",
        "Sam Patel",
        "zoe@example.com",
    ]
    maya = next(user for user in listed if user["id"] == MAYA.id)
    assert maya | {"added_at": None} == {
        "id": MAYA.id,
        "email": MAYA.email,
        "name": "Maya Ortiz",
        "role": "admin",
        "signed_in": True,
        "added_at": None,
    }
    assert maya["added_at"].endswith("Z")
    abe = listed[0]
    assert abe["id"].startswith("pending-") and abe["signed_in"] is False and abe["name"] is None
    assert abe["role"] == "admin"


def test_the_teammates_have_their_fixed_roles(api):
    assert {user["id"]: user["role"] for user in api.get("/users")} == {t.id: t.role for t in TEAMMATES}


# ---------- Who gets which role ----------


def test_a_new_person_with_no_entry_starts_as_read_only(app, api):
    assert _first_request(app, "alex@team.example")["role"] == "read_only"
    assert _listed(api)["alex@team.example"]["signed_in"] is True


def test_a_new_person_takes_the_role_they_were_added_with_in_any_case_and_the_entry_goes(app, api, engine):
    added = api.post("/users", {"email": "  Alex@Team.Example ", "role": "read_write"})
    assert added["email"] == "Alex@Team.Example"
    assert added["signed_in"] is False
    assert _pending(engine) == [("Alex@Team.Example", "read_write")]

    me = _first_request(app, "alex@TEAM.example")
    assert me["role"] == "read_write"
    assert _pending(engine) == []
    listed = api.get("/users")
    alex = next(user for user in listed if user["id"] == ALEX_ID)
    assert alex["email"] == "alex@TEAM.example"
    assert alex["signed_in"] is True
    # The date they were added on the Users page stays as their "Added" date.
    assert alex["added_at"] == added["added_at"]
    assert len(listed) == len(TEAMMATES) + 1


def test_a_changed_role_on_the_users_page_applies_from_the_next_request(api, api_as):
    sam = api_as(SAM)
    sam.org("Before")
    api.patch(f"/users/{SAM.id}", {"role": "read_only"})
    assert sam.post("/organizations", {"name": "After"}, status=403) == {"reason": "role"}
    api.patch(f"/users/{SAM.id}", {"role": "read_write"})
    sam.org("Allowed again")


# ---------- Adding a user ----------


@pytest.mark.parametrize(
    ("body", "message"),
    [
        ({"role": "read_only"}, "Enter an email address"),
        ({"email": "   ", "role": "read_only"}, "Enter an email address"),
        ({"email": None, "role": "read_only"}, "Enter an email address"),
        ({"email": "not-an-address", "role": "read_only"}, "Enter a valid email address"),
        ({"email": 42, "role": "read_only"}, "Enter an email address"),
        ({"email": f"{'a' * 310}@example.com", "role": "read_only"}, "Enter a valid email address"),
    ],
)
def test_a_missing_or_invalid_email_address_gets_its_message(api, engine, body, message):
    assert api.post("/users", body, status=422) == {"errors": {"email": message}}
    assert _pending(engine) == []


def test_a_role_must_be_one_of_the_three(api):
    assert api.post("/users", {"email": "jo@example.com"}, status=422) == {"errors": {"role": "Choose a role"}}
    assert api.post("/users", {"email": "jo@example.com", "role": "owner"}, status=422) == {
        "errors": {"role": "Choose a role"}
    }


@pytest.mark.parametrize("email", ["sam@accountable.example", " SAM@Accountable.example"])
def test_someone_who_is_already_a_user_is_refused(api, email):
    assert api.post("/users", {"email": email, "role": "admin"}, status=422) == {
        "errors": {"email": "This person is already a user"}
    }
    assert _listed(api)[SAM.email]["role"] == "read_write"


def test_someone_already_added_is_refused(api, engine):
    api.post("/users", {"email": "jo@example.com", "role": "read_only"})
    assert api.post("/users", {"email": "JO@example.com", "role": "admin"}, status=422) == {
        "errors": {"email": "This person is already a user"}
    }
    assert _pending(engine) == [("jo@example.com", "read_only")]


def test_adding_a_deleted_persons_address_gives_them_access_back_with_the_new_role(api, api_as):
    api.delete(f"/users/{SAM.id}")
    assert SAM.email not in _listed(api)
    added = api.post("/users", {"email": "Sam@Accountable.example", "role": "read_only"})
    assert added["id"] == SAM.id
    assert added["signed_in"] is True and added["role"] == "read_only"
    assert api_as(SAM).get("/me")["role"] == "read_only"


# ---------- Changing a role ----------


def test_an_admin_changes_someones_role(api):
    changed = api.patch(f"/users/{PRIYA.id}", {"role": "admin"})
    assert changed["role"] == "admin" and changed["id"] == PRIYA.id
    assert _listed(api)[PRIYA.email]["role"] == "admin"


def test_an_admin_cant_change_their_own_role_while_theyre_the_only_admin(api):
    for role in ("read_write", "read_only"):
        assert api.patch(f"/users/{MAYA.id}", {"role": role}, status=409) == {"detail": ONLY_ADMIN}
    assert api.patch(f"/users/{MAYA.id}", {"role": "admin"})["role"] == "admin"
    assert api.get("/me")["role"] == "admin"


def test_an_admin_can_change_their_own_role_once_theres_another(api):
    api.patch(f"/users/{SAM.id}", {"role": "admin"})
    assert api.patch(f"/users/{MAYA.id}", {"role": "read_only"})["role"] == "read_only"
    assert api.get("/me")["role"] == "read_only"
    assert api.get("/users", status=403) == {"reason": "role"}


def test_two_self_demotions_in_a_row_leave_one_admin(api, api_as):
    api.patch(f"/users/{SAM.id}", {"role": "admin"})
    sam = api_as(SAM)
    api.patch(f"/users/{MAYA.id}", {"role": "read_write"})
    assert sam.patch(f"/users/{SAM.id}", {"role": "read_write"}, status=409) == {"detail": ONLY_ADMIN}
    assert sam.get("/me")["role"] == "admin"


def test_an_admin_demoted_by_another_is_refused_in_the_same_write(api, api_as, engine):
    """Two admins demoting each other at the same moment: the role check before the write said yes to both,
    and the second write finds its admin no longer is one."""
    from backend import people
    from backend.constants import Role
    from backend.errors import Forbidden

    api.patch(f"/users/{SAM.id}", {"role": "admin"})
    api.patch(f"/users/{SAM.id}", {"role": "read_write"})  # Maya demotes Sam
    with db.write(engine) as conn, pytest.raises(Forbidden):
        people.change_role(conn, MAYA.id, Role.READ_ONLY, SAM.id)  # Sam's change, checked before Maya's
    assert api.get("/me")["role"] == "admin"


def test_a_role_change_for_someone_who_isnt_listed_is_a_404(api):
    api.delete(f"/users/{SAM.id}")
    for user_id in (SAM.id, "no-such-person", "pending-99", "pending-x"):
        assert api.patch(f"/users/{user_id}", {"role": "admin"}, status=404) == {"detail": "User not found"}


# ---------- Deleting ----------


def test_an_admin_cant_delete_themselves(api):
    assert api.delete(f"/users/{MAYA.id}", status=409) == {"detail": "You can't delete yourself."}
    assert MAYA.email in _listed(api)


def test_another_admin_can_delete_an_admin(api, api_as):
    api.patch(f"/users/{SAM.id}", {"role": "admin"})
    api_as(SAM).delete(f"/users/{MAYA.id}")
    assert api.get("/me", status=403) == {"reason": "removed"}


def test_deleting_keeps_the_row_so_added_by_still_names_the_person(api, api_as, engine):
    org = api_as(SAM).org("Added by Sam")
    api.delete(f"/users/{SAM.id}")
    assert SAM.email not in _listed(api)
    assert api.get(f"/organizations/{org['id']}")["created_by"] == {
        "id": SAM.id,
        "email": SAM.email,
        "name": "Sam Patel",
    }
    with db.read(engine) as conn:
        row = conn.execute(select(users.c.role, users.c.removed_at).where(users.c.id == SAM.id)).one()
    assert row.role == "read_write" and row.removed_at is not None
    assert api_as(SAM).get("/organizations", status=403) == {"reason": "removed"}
    assert api.delete(f"/users/{SAM.id}", status=404) == {"detail": "User not found"}


def test_a_deleted_person_who_signs_in_again_is_still_refused(app, api):
    _first_request(app, "alex@team.example")
    api.delete(f"/users/{ALEX_ID}")
    response = client_for(app, ALEX_ID, "alex@team.example").get("/api/me")
    assert (response.status_code, response.json()) == (403, {"reason": "removed"})


def test_a_pending_entry_can_be_changed_and_deleted(app, api, engine):
    added = api.post("/users", {"email": "jo@example.com", "role": "read_only"})
    changed = api.patch(f"/users/{added['id']}", {"role": "admin"})
    assert changed == {**added, "role": "admin"}
    assert _pending(engine) == [("jo@example.com", "admin")]
    api.delete(f"/users/{added['id']}")
    assert _pending(engine) == []
    assert "jo@example.com" not in _listed(api)
    assert api.delete(f"/users/{added['id']}", status=404) == {"detail": "User not found"}
    # Without the entry, they start as Read only.
    assert _first_request(app, "jo@example.com")["role"] == "read_only"


def test_read_and_write_and_read_only_cant_use_the_users_routes(api_as):
    for teammate in (SAM, PRIYA, JORDAN):
        person = api_as(teammate)
        assert person.get("/users", status=403) == {"reason": "role"}
        assert person.post("/users", {"email": "jo@example.com", "role": "admin"}, status=403) == {"reason": "role"}
        assert person.patch(f"/users/{teammate.id}", {"role": "admin"}, status=403) == {"reason": "role"}


def test_the_added_date_of_someone_never_added_is_their_first_sign_in(app, api, engine):
    _first_request(app, "alex@team.example")
    later = clock.now() + timedelta(days=3)
    with db.write(engine) as conn:
        conn.execute(update(users).where(users.c.id == ALEX_ID).values(updated_at=later))
    alex = _listed(api)["alex@team.example"]
    assert alex["added_at"][:10] == clock.now().date().isoformat()
