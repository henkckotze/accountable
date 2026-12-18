"""The addresses the backend answers: 127.0.0.1, localhost and, on Render, its own address."""

import pytest
from fastapi.testclient import TestClient

from backend.main import create_app
from backend.tests.conftest import settings_for, signed_in_headers

RENDER = "accountable.onrender.com"


@pytest.fixture
def on_render(engine, tmp_path):
    return create_app(settings_for(tmp_path / "accountable.db", render_hostname=RENDER))


def _get(app, host: str, path: str = "/api/organizations"):
    return TestClient(app, base_url=f"http://{host}", headers=signed_in_headers()).get(path)


@pytest.mark.parametrize("host", ["localhost", "127.0.0.1", "localhost:8000", "127.0.0.1:5173"])
def test_this_computer_is_allowed(app, host):
    assert _get(app, host).status_code == 200


@pytest.mark.parametrize("host", ["evil.example", "testserver", "accountable.onrender.com", "localhost.evil.example"])
def test_another_host_is_refused(app, host):
    response = _get(app, host)
    assert response.status_code == 400
    assert response.text == "Invalid host header"


def test_the_render_address_is_allowed_on_render(on_render):
    assert _get(on_render, RENDER).status_code == 200
    assert _get(on_render, f"{RENDER}:443").status_code == 200
    assert _get(on_render, "localhost").status_code == 200
    assert _get(on_render, "evil.example").status_code == 400


@pytest.mark.parametrize("host", ["evil.example", "10.0.0.7:10000", RENDER])
def test_the_health_check_answers_on_any_host(app, host):
    response = _get(app, host, "/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
