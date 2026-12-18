"""The stand-in for Supabase Auth signs in the made-up teammates, with Supabase's shapes and errors."""

import pytest

from backend import stand_in_auth
from backend.teammates import TEAMMATES
from backend.tests.conftest import local_client

TOKEN = f"{stand_in_auth.ISSUER}/token"


@pytest.fixture
def signed_out(app):
    return local_client(app, None)


def _sign_in(client, email, password=stand_in_auth.PASSWORD):
    return client.post(f"{TOKEN}?grant_type=password", json={"email": email, "password": password})


@pytest.mark.parametrize("teammate", TEAMMATES, ids=lambda t: t.email)
def test_each_teammate_signs_in_and_their_token_passes_the_real_check(signed_out, teammate):
    response = _sign_in(signed_out, teammate.email)
    assert response.status_code == 200, response.text
    session = response.json()
    assert session["token_type"] == "bearer"
    assert session["expires_in"] == 3600
    assert session["refresh_token"]
    assert session["user"]["id"] == teammate.id
    assert session["user"]["email"] == teammate.email

    headers = {"Authorization": f"Bearer {session['access_token']}"}
    assert signed_out.get("/api/organizations", headers=headers).status_code == 200
    assert signed_out.get(f"{stand_in_auth.ISSUER}/user", headers=headers).json()["id"] == teammate.id


@pytest.mark.parametrize(
    ("email", "password"),
    [("maya@accountable.example", "wrong"), ("someone@else.example", "stand-in"), ("", ""), (None, None)],
)
def test_a_wrong_password_or_anyone_else_gets_supabases_answer(signed_out, email, password):
    response = _sign_in(signed_out, email, password)
    assert response.status_code == 400
    assert response.json() == {"code": "invalid_credentials", "message": "Invalid login credentials"}
    assert response.headers["x-supabase-api-version"] == "2024-01-01"


def test_the_email_address_is_read_in_any_case(signed_out):
    assert _sign_in(signed_out, "  Maya@Accountable.Example ").status_code == 200


def test_renewing_a_session_gives_a_new_token_and_uses_up_the_old_refresh_token(signed_out):
    first = _sign_in(signed_out, "sam@accountable.example").json()
    renewed = signed_out.post(f"{TOKEN}?grant_type=refresh_token", json={"refresh_token": first["refresh_token"]})
    assert renewed.status_code == 200, renewed.text
    assert renewed.json()["user"]["email"] == "sam@accountable.example"
    assert renewed.json()["refresh_token"] != first["refresh_token"]
    again = signed_out.post(f"{TOKEN}?grant_type=refresh_token", json={"refresh_token": first["refresh_token"]})
    assert again.status_code == 400
    assert again.json()["code"] == "refresh_token_not_found"


def test_signing_out_ends_only_this_session(signed_out):
    here = _sign_in(signed_out, "priya@accountable.example").json()
    elsewhere = _sign_in(signed_out, "priya@accountable.example").json()
    response = signed_out.post(
        f"{stand_in_auth.ISSUER}/logout?scope=local", headers={"Authorization": f"Bearer {here['access_token']}"}
    )
    assert response.status_code == 204

    def renew(session):
        return signed_out.post(f"{TOKEN}?grant_type=refresh_token", json={"refresh_token": session["refresh_token"]})

    assert renew(here).status_code == 400
    assert renew(elsewhere).status_code == 200


def test_signing_out_without_a_valid_token_is_refused(signed_out):
    assert signed_out.post(f"{stand_in_auth.ISSUER}/logout?scope=local").status_code == 401
    assert signed_out.get(f"{stand_in_auth.ISSUER}/user").status_code == 401


def test_an_unknown_grant_is_refused(signed_out):
    assert signed_out.post(f"{TOKEN}?grant_type=magic_link", json={}).status_code == 400
