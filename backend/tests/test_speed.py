"""On the large data set, every GET route and a move answer within 200 ms (spec 9)."""

import time
from collections import Counter

import pytest

from backend.main import create_app
from backend.tests.conftest import local_client, settings_for

LIMIT_MS = 200


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    settings = settings_for(tmp_path_factory.mktemp("speed") / "speed.db", test_mode=True)
    with local_client(create_app(settings)) as test_client:
        assert test_client.post("/api/test/reset", json={"dataset": "large"}).status_code == 200
        yield test_client


def _timed(client, method, path, **kwargs):
    client.request(method, path, **kwargs)  # one warm-up call
    started = time.perf_counter()
    response = client.request(method, path, **kwargs)
    elapsed = (time.perf_counter() - started) * 1000
    assert response.status_code < 400, response.text
    return elapsed


def _busiest(client, kind):
    """The record with the most linked records, so the timings are the worst case."""
    deals = client.get("/api/deals").json()
    if kind == "contact":
        return Counter(d["main_contact_id"] for d in deals).most_common(1)[0][0]
    if kind == "organization":
        return Counter(d["organization_id"] for d in deals if d["organization_id"]).most_common(1)[0][0]
    return deals[0]["id"]


def test_every_get_route_answers_within_200_ms(client):
    org, contact, deal = _busiest(client, "organization"), _busiest(client, "contact"), _busiest(client, "deal")
    paths = [
        "/api/dashboard",
        "/api/organizations",
        "/api/contacts",
        "/api/deals",
        f"/api/organizations/{org}",
        f"/api/organizations/{org}/timeline",
        f"/api/organizations/{org}/delete-impact",
        f"/api/contacts/{contact}",
        f"/api/contacts/{contact}/timeline",
        f"/api/contacts/{contact}/delete-impact",
        f"/api/deals/{deal}",
        f"/api/deals/{deal}/timeline",
        f"/api/deals/{deal}/delete-impact",
        # One common letter matches the most names: the slowest search there is.
        "/api/search?q=a",
        "/api/me",
    ]
    timings = {path: _timed(client, "GET", path) for path in paths}
    slow = {path: round(ms) for path, ms in timings.items() if ms > LIMIT_MS}
    assert slow == {}, f"Over {LIMIT_MS} ms: {slow}"


def test_a_move_answers_within_200_ms(client):
    deals = client.get("/api/deals").json()
    won = next(d for d in deals if d["stage"] == "won")
    # Into the middle of the biggest column and back again, so both renumber hundreds of cards.
    timings = [
        _timed(client, "POST", f"/api/deals/{won['id']}/move", json={"stage": "won", "index": 200}),
        _timed(client, "POST", f"/api/deals/{won['id']}/move", json={"stage": "lost", "index": 100}),
    ]
    assert max(timings) < LIMIT_MS, timings
