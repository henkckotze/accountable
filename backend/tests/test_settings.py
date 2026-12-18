"""The backend refuses to start with settings that could let a test or the stand-in reach the team's
database, or that leave nobody able to sign in."""

import pytest

from backend.main import create_app
from backend.settings import Settings, load_settings

TEAM_DATABASE = "postgresql://postgres.abcd:secret@127.0.0.1:9/postgres"  # never reached
SUPABASE = "https://abcd1234.supabase.co"


@pytest.mark.parametrize(
    ("settings", "message"),
    [
        (Settings(database_url=TEAM_DATABASE, supabase_url=SUPABASE, test_mode=True), "ACCOUNTABLE_TEST_MODE"),
        (Settings(database_url=TEAM_DATABASE, stand_in_auth=True), "ACCOUNTABLE_STAND_IN_AUTH"),
        (Settings(), "SUPABASE_URL isn't set"),
    ],
)
def test_the_backend_refuses_to_start(settings, message):
    with pytest.raises(SystemExit, match=message):
        create_app(settings)


def test_the_settings_come_from_the_environment(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f" {TEAM_DATABASE} ")
    monkeypatch.setenv("SUPABASE_URL", SUPABASE)
    monkeypatch.setenv("RENDER_EXTERNAL_HOSTNAME", "accountable.onrender.com")
    monkeypatch.setenv("ACCOUNTABLE_STAND_IN_AUTH", "1")
    monkeypatch.setenv("ACCOUNTABLE_TEST_MODE", "0")
    settings = load_settings()
    assert settings.database_url == TEAM_DATABASE
    assert settings.supabase_url == SUPABASE
    assert settings.render_hostname == "accountable.onrender.com"
    assert settings.stand_in_auth is True
    assert settings.test_mode is False


def test_unset_settings_are_none(monkeypatch):
    for name in ("DATABASE_URL", "SUPABASE_URL", "RENDER_EXTERNAL_HOSTNAME", "ACCOUNTABLE_STAND_IN_AUTH"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("SUPABASE_URL", "  ")
    settings = load_settings()
    assert (settings.database_url, settings.supabase_url, settings.render_hostname) == (None, None, None)
    assert settings.stand_in_auth is False


@pytest.mark.parametrize(("name", "value"), [("ACCOUNTABLE_API_PORT", "http"), ("ACCOUNTABLE_TODAY", "yesterday")])
def test_a_bad_setting_stops_with_its_name(monkeypatch, name, value):
    monkeypatch.setenv(name, value)
    with pytest.raises(SystemExit, match=name):
        load_settings()
