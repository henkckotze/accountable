"""Signed out, every API route refuses (criterion 2). The test walks every route the app has, so a new
route can't be left open."""

import logging
import re
import time

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from jwt.exceptions import PyJWKClientConnectionError, PyJWKClientError

from backend import stand_in_auth
from backend.auth import StaticKeys, TokenChecker, supabase_checker
from backend.errors import NotSignedIn, SignInServiceDown
from backend.main import create_app
from backend.teammates import MAYA
from backend.tests.conftest import local_client, settings_for

OPEN_ROUTES = {"/api/health"}


def _api_routes(app) -> list[tuple[str, str]]:
    """Every method and path under /api, except the health check, with 1 for each id in the path. The
    OpenAPI schema lists every route the app has, however its routers are nested."""
    found = []
    for path, operations in app.openapi()["paths"].items():
        if path.startswith("/api") and path not in OPEN_ROUTES:
            found += [(method.upper(), re.sub(r"\{[^}]+\}", "1", path)) for method in operations]
    return found


def _signed_by_another_key() -> str:
    claims = jwt.decode(stand_in_auth.access_token(MAYA.id, MAYA.email), options={"verify_signature": False})
    other_key = ec.generate_private_key(ec.SECP256R1())
    return jwt.encode(claims, other_key, algorithm="ES256", headers={"kid": stand_in_auth.KEY_ID})


BAD_TOKENS = {
    "no token": lambda: None,
    "an expired token": lambda: stand_in_auth.access_token(MAYA.id, MAYA.email, issued_at=int(time.time()) - 7200),
    "a token signed by another key": _signed_by_another_key,
    "a token for another project": lambda: stand_in_auth.access_token(
        MAYA.id, MAYA.email, issuer="https://another-project.supabase.co/auth/v1"
    ),
    "not a token at all": lambda: "not-a-token",
}


@pytest.mark.parametrize("problem", BAD_TOKENS)
def test_every_api_route_refuses_a_request_without_a_valid_token(app, problem):
    token = BAD_TOKENS[problem]()
    routes = _api_routes(app)
    assert len(routes) >= 20, routes  # the walk found the app's routes
    assert ("POST", "/api/test/reset") in routes
    assert {("GET", "/api/me"), ("PATCH", "/api/me"), ("GET", "/api/search")} <= set(routes)
    client = local_client(app, None)
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    for method, path in routes:
        response = client.request(method, path, headers=headers, json={"name": "Should not be added"})
        assert response.status_code == 401, (method, path, response.text)
        assert response.json() == {"detail": "Sign in to continue"}


def test_a_refused_request_changes_nothing(app, api):
    api.org("Brightline Logistics")
    signed_out = local_client(app, None)
    assert signed_out.post("/api/organizations", json={"name": "Sneaked in"}).status_code == 401
    assert signed_out.post("/api/test/reset", json={"dataset": "sample"}).status_code == 401
    assert [o["name"] for o in api.get("/organizations")] == ["Brightline Logistics"]


def test_the_health_check_answers_signed_out(app):
    response = local_client(app, None).get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_a_token_needs_bearer_and_an_email(app):
    token = stand_in_auth.access_token(MAYA.id, MAYA.email)
    client = local_client(app, None)
    assert client.get("/api/organizations", headers={"Authorization": token}).status_code == 401
    assert client.get("/api/organizations", headers={"Authorization": f"Basic {token}"}).status_code == 401
    no_email = stand_in_auth.access_token(MAYA.id, "")
    assert client.get("/api/organizations", headers={"Authorization": f"Bearer {no_email}"}).status_code == 401
    assert client.get("/api/organizations", headers={"Authorization": f"bearer {token}"}).status_code == 200


def test_with_supabase_the_backend_checks_tokens_from_the_projects_address(tmp_path):
    """The real check: keys from SUPABASE_URL's key set, tokens issued by SUPABASE_URL/auth/v1. The tests
    give it the keys directly instead of fetching them."""
    url = "https://abcd1234.supabase.co"
    app = create_app(settings_for(tmp_path / "a.db", stand_in_auth=False, supabase_url=url))
    checker = app.state.token_checker
    assert checker.issuer == f"{url}/auth/v1"
    assert checker.keys.uri == f"{url}/auth/v1/.well-known/jwks.json"

    app.state.token_checker = TokenChecker(checker.issuer, StaticKeys(stand_in_auth.public_key()))
    client = local_client(app, None)
    ours = stand_in_auth.access_token(MAYA.id, MAYA.email, issuer=f"{url}/auth/v1")
    assert client.get("/api/organizations", headers={"Authorization": f"Bearer {ours}"}).status_code == 200
    stand_in = stand_in_auth.access_token(MAYA.id, MAYA.email)
    assert client.get("/api/organizations", headers={"Authorization": f"Bearer {stand_in}"}).status_code == 401
    assert client.post(f"{stand_in_auth.ISSUER}/token?grant_type=password", json={}).status_code == 404


def test_the_projects_address_may_end_with_a_slash():
    assert supabase_checker("https://abcd1234.supabase.co/").issuer == "https://abcd1234.supabase.co/auth/v1"


class FailingKeys:
    def __init__(self, error: Exception):
        self.error = error

    def get_signing_key_from_jwt(self, token: str):
        raise self.error


def test_a_project_with_no_signing_keys_says_why(caplog):
    checker = TokenChecker(
        "https://x.supabase.co/auth/v1",
        FailingKeys(PyJWKClientError("The JWKS endpoint did not contain any signing keys")),
    )
    with caplog.at_level(logging.ERROR), pytest.raises(NotSignedIn):
        checker.person(stand_in_auth.access_token(MAYA.id, MAYA.email))
    assert "not the legacy secret" in caplog.text


def test_keys_that_cant_be_fetched_are_a_503_not_a_sign_out(app):
    app.state.token_checker = TokenChecker(stand_in_auth.ISSUER, FailingKeys(PyJWKClientConnectionError("timed out")))
    response = local_client(app).get("/api/organizations")
    assert response.status_code == 503
    assert response.json() == {"detail": "Couldn't reach the sign-in service"}
    with pytest.raises(SignInServiceDown):
        app.state.token_checker.person(stand_in_auth.access_token(MAYA.id, MAYA.email))
