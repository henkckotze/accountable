"""Each test gets its own database in a temporary folder, and today is pinned to 15 Dec 2026."""

from datetime import date

import pytest

from backend import clock
from backend.db import make_engine, write
from backend.migrate import migrate

TODAY = date(2026, 12, 15)


def local_client(app):
    """A test client whose requests are addressed to localhost, as the browser's are. The app refuses
    any other host name, including the test client's usual "testserver"."""
    from fastapi.testclient import TestClient

    return TestClient(app, base_url="http://localhost")


@pytest.fixture(autouse=True)
def pinned_clock():
    clock.set_today(TODAY)
    yield
    clock.set_today(None)


@pytest.fixture
def engine(tmp_path):
    engine = make_engine(tmp_path / "accountable.db")
    migrate(engine)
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
    from backend.settings import Settings

    def make(test_mode: bool = True):
        return create_app(Settings(db_path=tmp_path / "accountable.db", test_mode=test_mode, today=TODAY))

    return make


@pytest.fixture
def client(engine, make_app):
    with local_client(make_app()) as test_client:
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
