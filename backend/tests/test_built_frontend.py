"""The built app: the backend serves the built frontend from frontend/dist, with index.html for the
app's own addresses, and never for an address under /api."""

import pytest

from backend.main import create_app
from backend.tests.conftest import local_client, settings_for

INDEX = "<!doctype html><title>Accountable</title>"


@pytest.fixture
def built(tmp_path):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text(INDEX)
    (dist / "assets" / "app-1a2b.js").write_text("console.log('app')")
    (tmp_path / "secret.txt").write_text("not for the browser")
    return local_client(create_app(settings_for(tmp_path / "a.db", frontend_dist=dist)), None)


def test_a_file_in_the_build_is_served(built):
    response = built.get("/assets/app-1a2b.js")
    assert response.status_code == 200
    assert response.text == "console.log('app')"


@pytest.mark.parametrize("path", ["/", "/deals/12", "/organizations", "/pipeline?x=1", "/assets/missing.js"])
def test_any_other_address_outside_api_gets_index_html(built, path):
    response = built.get(path)
    assert response.status_code == 200
    assert response.text == INDEX
    assert response.headers["cache-control"] == "no-cache"


@pytest.mark.parametrize("path", ["/api", "/api/nothing-here", "/api/deals/12/nothing"])
def test_an_address_under_api_never_gets_index_html(built, path):
    response = built.get(path)
    assert response.status_code in (401, 404)
    assert INDEX not in response.text


def test_the_api_still_answers(built):
    assert built.get("/api/health").json() == {"status": "ok"}


def test_files_outside_the_build_are_never_served(built):
    assert "not for the browser" not in built.get("/../secret.txt").text
    assert "not for the browser" not in built.get("/%2e%2e/secret.txt").text


def test_without_a_build_there_is_no_frontend(app):
    assert local_client(app, None).get("/deals/12").status_code == 404
