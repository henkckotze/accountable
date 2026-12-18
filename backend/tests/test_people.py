"""People come from their token: a new person is added to users, and a changed email address is kept up
to date (architecture.md, Checking sign-in)."""

from sqlalchemy import select

from backend import db, people, stand_in_auth
from backend.tables import users
from backend.teammates import JORDAN, MAYA, TEAMMATES
from backend.tests.conftest import local_client

ALEX_ID = "7d3b8f8e-5a3c-4c1e-9f5e-2b6a1c0d9e11"


def _as(app, user_id: str, email: str):
    client = local_client(app, None)
    client.headers["Authorization"] = f"Bearer {stand_in_auth.access_token(user_id, email)}"
    return client


def _users(engine) -> dict[str, tuple[str, str | None]]:
    with db.read(engine) as conn:
        return {row.id: (row.email, row.name) for row in conn.execute(select(users))}


def test_a_new_person_is_added_on_their_first_request(app, engine):
    assert _as(app, ALEX_ID, "alex@team.example").get("/api/organizations").status_code == 200
    assert _users(engine)[ALEX_ID] == ("alex@team.example", None)


def test_a_changed_email_address_is_kept_up_to_date(app, engine):
    _as(app, ALEX_ID, "alex@team.example").get("/api/organizations")
    _as(app, ALEX_ID, "alex.new@team.example").get("/api/organizations")
    assert _users(engine)[ALEX_ID] == ("alex.new@team.example", None)
    assert len([user_id for user_id in _users(engine) if user_id == ALEX_ID]) == 1


def test_a_changed_email_address_keeps_the_name(app, engine):
    _as(app, ALEX_ID, "alex@team.example").get("/api/organizations")
    with db.write(engine) as conn:
        people.set_name(conn, ALEX_ID, "Alex Moreau")
    _as(app, ALEX_ID, "alex.new@team.example").get("/api/organizations")
    assert _users(engine)[ALEX_ID] == ("alex.new@team.example", "Alex Moreau")


def test_putting_back_the_teammates_keeps_everyone_else(app, engine):
    _as(app, ALEX_ID, "alex@team.example").get("/api/organizations")
    with db.write(engine) as conn:
        people.put_back_teammates(conn)
        people.set_name(conn, ALEX_ID, "Alex Moreau")
        people.set_name(conn, JORDAN.id, "Jordan Lee")
        people.put_back_teammates(conn)
    found = _users(engine)
    assert found[ALEX_ID] == ("alex@team.example", "Alex Moreau")
    assert {t.id: (t.email, t.name) for t in TEAMMATES}.items() <= found.items()
    assert found[JORDAN.id] == (JORDAN.email, None)


def test_reading_a_person(engine):
    with db.write(engine) as conn:
        people.put_back_teammates(conn)
        assert people.get(conn, MAYA.id) == {"id": MAYA.id, "email": MAYA.email, "name": "Maya Ortiz"}
