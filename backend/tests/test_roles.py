"""Roles on the server (RBAC.md, On the server): every route walked for each role, a deleted person refused
everywhere, and an app with a route that declares no role refusing to start. The walk covers every route
the OpenAPI schema lists, as test_auth.py's does for tokens, so a new route can't be left open."""

import pytest
from fastapi import APIRouter
from sqlalchemy import select, update

from backend import clock, db
from backend.api.routes import ROUTERS
from backend.tables import metadata, users
from backend.teammates import JORDAN, MAYA, PRIYA, SAM
from backend.tests.conftest import api_routes, local_client

ANYONE, EDITORS, ADMINS = "anyone", "editors", "admins"
ALLOWED = {
    MAYA.role: {ANYONE, EDITORS, ADMINS},
    SAM.role: {ANYONE, EDITORS},
    PRIYA.role: {ANYONE},
}
BODY = {"name": "Should not be added"}


def needs(method: str, path: str) -> str:
    """What each route needs, as RBAC.md says: reading is open to every role, and so is setting your own
    name; the Users page's routes and the test reset need Admin; every other change needs Admin or Read and
    write."""
    if path.startswith("/api/users") or path == "/api/test/reset":
        return ADMINS
    if method == "GET" or (method, path) == ("PATCH", "/api/me"):
        return ANYONE
    return EDITORS


def _everything(engine) -> dict:
    with db.read(engine) as conn:
        return {name: conn.execute(select(table)).all() for name, table in metadata.tables.items()}


@pytest.fixture
def records(api):
    """An organization, contact, deal and activity, each with the id 1 that the walk sends."""
    org = api.org()
    contact = api.contact(organization_id=org["id"])
    deal = api.deal(contact["id"], organization_id=org["id"])
    api.activity(deal_id=deal["id"], follow_up_date="2026-12-20")
    assert {org["id"], contact["id"], deal["id"]} == {1}


def _answer(response) -> tuple[int, object]:
    return response.status_code, response.json() if response.content else None


def _walk(app, teammate):
    client = local_client(app, teammate)
    for method, path in api_routes(app):
        yield method, path, client.request(method, path, json=BODY)


def test_the_walk_finds_every_kind_of_route(app):
    found = {needs(method, path) for method, path in api_routes(app)}
    assert found == {ANYONE, EDITORS, ADMINS}


def test_read_only_is_refused_every_change_and_the_database_is_unchanged(app, engine, records):
    before = _everything(engine)
    refused = 0
    for method, path, response in _walk(app, PRIYA):
        if needs(method, path) == ANYONE:
            assert response.status_code != 403, (method, path, response.text)
        else:
            assert _answer(response) == (403, {"reason": "role"}), (method, path)
            refused += 1
    assert refused >= 14
    after = _everything(engine)
    assert {name: rows for name, rows in after.items() if name != "users"} == {
        name: rows for name, rows in before.items() if name != "users"
    }
    # Only setting her own name, which every role may do, changed her row.
    assert [row for row in after["users"] if row.id != PRIYA.id] == [
        row for row in before["users"] if row.id != PRIYA.id
    ]


@pytest.mark.parametrize("teammate", [SAM, MAYA], ids=lambda t: t.role)
def test_each_role_gets_past_the_role_check_where_it_may(app, records, teammate):
    for method, path, response in _walk(app, teammate):
        if needs(method, path) in ALLOWED[teammate.role]:
            assert response.status_code != 403, (method, path, response.text)
        else:
            assert _answer(response) == (403, {"reason": "role"}), (method, path)


def test_a_deleted_person_is_refused_on_every_route(app, engine, records):
    with db.write(engine) as conn:
        conn.execute(update(users).where(users.c.id == JORDAN.id).values(removed_at=clock.now()))
    before = _everything(engine)
    walked = list(_walk(app, JORDAN))
    assert ("GET", "/api/me") in [(method, path) for method, path, _ in walked]
    for method, path, response in walked:
        assert _answer(response) == (403, {"reason": "removed"}), (method, path)
    assert _everything(engine) == before
    assert local_client(app, JORDAN).get("/api/health").status_code == 200


def test_no_token_is_still_a_401_before_any_role_check(app):
    client = local_client(app, None)
    for method, path in api_routes(app):
        assert client.request(method, path, json=BODY).status_code == 401, (method, path)


def test_a_changed_role_applies_from_the_next_request(api_as, engine):
    sam = api_as(SAM)
    sam.org("Before the change")
    with db.write(engine) as conn:
        conn.execute(update(users).where(users.c.id == SAM.id).values(role="read_only"))
    assert sam.post("/organizations", {"name": "After the change"}, status=403) == {"reason": "role"}
    assert sam.get("/me")["role"] == "read_only"
    with db.write(engine) as conn:
        conn.execute(update(users).where(users.c.id == SAM.id).values(role="read_write"))
    sam.org("Allowed again")


def test_an_app_with_a_route_that_declares_no_role_refuses_to_start(engine, make_app, monkeypatch):
    forgotten = APIRouter()

    @forgotten.get("/forgotten")
    def no_role_declared() -> dict[str, str]:
        return {}

    monkeypatch.setattr("backend.main.ROUTERS", [*ROUTERS, forgotten])
    with pytest.raises(RuntimeError, match="GET /api/forgotten"):
        make_app()
