"""npm run seed's command (uv run python -m backend.seed), run with its own database."""

import os
import subprocess
from pathlib import Path

import pytest
from sqlalchemy import insert, select

from backend import clock, db
from backend.db import make_engine
from backend.main import create_app
from backend.tables import users
from backend.teammates import MAYA
from backend.tests.conftest import TODAY, local_client, settings_for

ROOT = Path(__file__).resolve().parents[2]


def seed(db_path: Path, answer: str | None, **settings: str) -> subprocess.CompletedProcess:
    env = {**os.environ, "ACCOUNTABLE_DB_PATH": str(db_path), "ACCOUNTABLE_TODAY": TODAY.isoformat(), **settings}
    return subprocess.run(
        ["uv", "run", "--offline", "python", "-m", "backend.seed"],
        cwd=ROOT,
        env=env,
        input=answer,
        capture_output=True,
        text=True,
        timeout=60,
        check=False,  # the tests check returncode themselves, with stderr as the message
    )


ALEX = {"id": "7d3b8f8e-5a3c-4c1e-9f5e-2b6a1c0d9e11", "email": "alex@team.example", "name": "Alex Moreau"}


@pytest.fixture
def changed_db(tmp_path):
    """A database with the sample data, then one organization added and one deal deleted, and someone
    who isn't one of the teammates signed in with a name."""
    path = tmp_path / "accountable.db"
    app = create_app(settings_for(path))
    with local_client(app) as client:
        client.post("/api/organizations", json={"name": "Added by me"})
        client.delete(f"/api/deals/{client.get('/api/deals').json()[0]['id']}")
    with db.write(app.state.engine) as conn:
        conn.execute(insert(users).values(**ALEX, created_at=clock.now(), updated_at=clock.now()))
    app.state.engine.dispose()
    return path


def _people(path: Path) -> dict[str, tuple[str, str | None]]:
    engine = make_engine(path)
    with db.read(engine) as conn:
        found = {r.id: (r.email, r.name) for r in conn.execute(select(users))}
    engine.dispose()
    return found


def _state(path: Path):
    with local_client(create_app(settings_for(path))) as client:
        return len(client.get("/api/organizations").json()), len(client.get("/api/deals").json())


def test_no_leaves_everything_as_it_was(changed_db):
    result = seed(changed_db, "no\n")
    assert result.returncode == 0, result.stderr
    assert "This deletes your 25 organizations, 90 contacts, 74 deals and" in result.stdout
    assert "Type yes to continue:" in result.stdout
    assert result.stdout.strip().endswith("Nothing changed.")
    assert _state(changed_db) == (25, 74)


def test_yes_brings_back_the_sample_data(changed_db):
    result = seed(changed_db, "yes\n")
    assert result.returncode == 0, result.stderr
    assert "The sample data is back" in result.stdout
    assert _state(changed_db) == (24, 75)


def test_yes_keeps_the_people_who_signed_in_with_their_names(changed_db):
    assert seed(changed_db, "yes\n").returncode == 0
    found = _people(changed_db)
    assert found[ALEX["id"]] == ("alex@team.example", "Alex Moreau")
    assert found[MAYA.id] == (MAYA.email, "Maya Ortiz")


def test_a_database_url_in_the_environment_is_ignored(changed_db):
    """npm run seed works only on the local database, even when the team's database is named (criterion 8)."""
    result = seed(changed_db, "yes\n", DATABASE_URL="postgresql://postgres.abcd:secret@127.0.0.1:9/postgres")
    assert result.returncode == 0, result.stderr
    assert "This deletes your 25 organizations" in result.stdout
    assert _state(changed_db) == (24, 75)


def test_yes_in_any_case_with_spaces(changed_db):
    assert "The sample data is back" in seed(changed_db, "  YES \n").stdout
    assert _state(changed_db) == (24, 75)


def test_no_answer_at_all_changes_nothing(changed_db):
    for answer in ("\n", None):
        result = seed(changed_db, answer)
        assert result.returncode == 0, result.stderr
        assert "Nothing changed." in result.stdout
    assert _state(changed_db) == (25, 74)


def test_with_no_database_it_creates_one_with_the_sample_data(tmp_path):
    path = tmp_path / "new" / "accountable.db"
    result = seed(path, None)
    assert result.returncode == 0, result.stderr
    assert "Created a new database with the sample data" in result.stdout
    assert "Type yes" not in result.stdout
    assert _state(path) == (24, 75)
