"""Each test gets its own database in a temporary folder, and today is pinned to 15 Dec 2026.

The test client signs in as Maya, one of the made-up teammates, with a token from the stand-in for
Supabase Auth, and sends the device's date as the browser does. api_as(teammate) signs in someone else.
"""

import re
from contextlib import ExitStack
from dataclasses import replace
from datetime import date
from pathlib import Path

import pytest

from backend import clock, people, stand_in_auth
from backend.db import make_engine, write
from backend.migrate import migrate
from backend.settings import Settings
from backend.teammates import MAYA, Teammate

TODAY = date(2026, 12, 15)
OPEN_ROUTES = {"/api/health"}
# The tests never serve a built frontend, even when frontend/dist exists on this computer.
NO_FRONTEND = Path("/no-built-frontend")


def api_routes(app) -> list[tuple[str, str]]:
    """Every method and path under /api, except the health check, with 1 for each id in the path. The
    OpenAPI schema lists every route the app has, however its routers are nested."""
    found = []
    for path, operations in app.openapi()["paths"].items():
        if path.startswith("/api") and path not in OPEN_ROUTES:
            found += [(method.upper(), re.sub(r"\{[^}]+\}", "1", path)) for method in operations]
    return found


def signed_in_headers(teammate: Teammate = MAYA) -> dict[str, str]:
    token = stand_in_auth.access_token(teammate.id, teammate.email)
    return {"Authorization": f"Bearer {token}", "X-Today": TODAY.isoformat()}


def local_client(app, teammate: Teammate | None = MAYA):
    """A test client whose requests are addressed to localhost, as the browser's are, signed in as the
    teammate (or signed out with None). The app refuses any other host name, including the test client's
    usual "testserver"."""
    from fastapi.testclient import TestClient

    headers = signed_in_headers(teammate) if teammate else {}
    return TestClient(app, base_url="http://localhost", headers=headers)


def client_for(app, user_id: str, email: str):
    """A test client signed in as someone who isn't one of the teammates, such as a person signing in for
    the first time, with a token the stand-in signs."""
    client = local_client(app, None)
    client.headers["Authorization"] = f"Bearer {stand_in_auth.access_token(user_id, email)}"
    client.headers["X-Today"] = TODAY.isoformat()
    return client


def settings_for(db_path: Path, **overrides) -> Settings:
    """Settings for a test app: its own database, the stand-in for sign-in, and today pinned."""
    settings = Settings(db_path=db_path, stand_in_auth=True, today=TODAY, frontend_dist=NO_FRONTEND)
    return replace(settings, **overrides)


@pytest.fixture(autouse=True)
def pinned_clock():
    clock.set_today(TODAY)
    yield
    clock.set_today(None)


@pytest.fixture
def engine(tmp_path):
    """A migrated database with the made-up teammates in users, as the sample data has them."""
    engine = make_engine(tmp_path / "accountable.db")
    migrate(engine)
    with write(engine) as conn:
        people.put_back_teammates(conn)
    yield engine
    engine.dispose()


@pytest.fixture
def conn(engine):
    """One write transaction for the whole test, committed at the end."""
    with write(engine) as connection:
        yield connection


@pytest.fixture
def make_app(tmp_path):
    """Makes the app on the test's database file. With the engine fixture, the database already exists,
    so no sample data is loaded."""
    from backend.main import create_app

    def make(test_mode: bool = True):
        return create_app(settings_for(tmp_path / "accountable.db", test_mode=test_mode))

    return make


@pytest.fixture
def app(engine, make_app):
    return make_app()


@pytest.fixture
def client(app):
    with local_client(app) as test_client:
        yield test_client


class Api:
    """Small helpers that check the status code and return the JSON."""

    def __init__(self, client):
        self.client = client

    def get(self, path, status=200, **params):
        response = self.client.get(f"/api{path}", params=params)
        assert response.status_code == status, response.text
        return response.json()

    def post(self, path, body=None, status=201):
        response = self.client.post(f"/api{path}", json=body)
        assert response.status_code == status, response.text
        return response.json()

    def patch(self, path, body, status=200):
        response = self.client.patch(f"/api{path}", json=body)
        assert response.status_code == status, response.text
        return response.json()

    def delete(self, path, status=204):
        response = self.client.delete(f"/api{path}")
        assert response.status_code == status, response.text
        return response.json() if response.content else None

    # Records with sensible defaults
    def org(self, name="Brightline Logistics", **fields):
        return self.post("/organizations", {"name": name, **fields})

    def contact(self, name="Sarah Chen", **fields):
        return self.post("/contacts", {"name": name, **fields})

    def deal(self, main_contact_id, name="Brightline renewal", value=64_000, **fields):
        return self.post("/deals", {"name": name, "main_contact_id": main_contact_id, "value": value, **fields})

    def activity(self, description="Talked through the renewal terms", **fields):
        return self.post("/activities", {"description": description, **fields})


@pytest.fixture
def api(client):
    return Api(client)


@pytest.fixture
def api_as(app):
    """api_as(SAM) gives the helpers for another teammate, signed in to the same app."""
    with ExitStack() as stack:

        def make(teammate: Teammate) -> Api:
            return Api(stack.enter_context(local_client(app, teammate)))

        yield make
