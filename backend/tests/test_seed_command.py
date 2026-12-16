"""npm run seed's command (uv run python -m backend.seed), run with its own database."""

import os
import subprocess
from pathlib import Path

import pytest

from backend.main import create_app
from backend.settings import Settings
from backend.tests.conftest import TODAY, local_client

ROOT = Path(__file__).resolve().parents[2]


def seed(db_path: Path, answer: str | None) -> subprocess.CompletedProcess:
    env = {**os.environ, "ACCOUNTABLE_DB_PATH": str(db_path), "ACCOUNTABLE_TODAY": TODAY.isoformat()}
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


@pytest.fixture
def changed_db(tmp_path):
    """A database with the sample data, then one organization added and one deal deleted."""
    path = tmp_path / "accountable.db"
    with local_client(create_app(Settings(db_path=path, today=TODAY))) as client:
        client.post("/api/organizations", json={"name": "Added by me"})
        client.delete(f"/api/deals/{client.get('/api/deals').json()[0]['id']}")
    return path


def _state(path: Path):
    with local_client(create_app(Settings(db_path=path, today=TODAY))) as client:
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
