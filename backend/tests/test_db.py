"""The Postgres engine for Supabase, checked without connecting to a database."""

import pytest
from sqlalchemy import create_engine, event

from backend.db import WRITE_LOCK_KEY, make_engine, take_write_lock

TEAM_DATABASE = "postgresql://postgres.abcd:secret@aws-0-eu-west-1.pooler.supabase.com:5432/postgres"


@pytest.fixture
def postgres():
    engine = make_engine(TEAM_DATABASE)
    yield engine
    engine.dispose()


def test_a_postgres_url_gets_psycopg(postgres):
    assert postgres.dialect.name == "postgresql"
    assert postgres.dialect.driver == "psycopg"
    assert postgres.url.host == "aws-0-eu-west-1.pooler.supabase.com"


def test_the_scheme_supabase_gives_and_the_short_one_both_work():
    for url in (TEAM_DATABASE, TEAM_DATABASE.replace("postgresql://", "postgres://")):
        engine = make_engine(url)
        assert engine.dialect.driver == "psycopg"
        engine.dispose()


def test_a_small_pool_that_checks_each_connection_before_using_it(postgres):
    assert postgres.pool._pre_ping is True
    assert postgres.pool.size() == 3


def test_every_write_takes_the_write_lock_first_and_reads_dont(postgres):
    assert event.contains(postgres, "begin", take_write_lock)
    # A real connection, to SQLite, where Postgres's lock function only records the key it's given.
    locks: list[int] = []
    engine = create_engine("sqlite://")
    event.listen(
        engine,
        "connect",
        lambda dbapi, _record: dbapi.create_function("pg_advisory_xact_lock", 1, locks.append),
    )
    with engine.connect() as connection:
        take_write_lock(connection)
        assert locks == []
        take_write_lock(connection.execution_options(write=True))
        assert locks == [WRITE_LOCK_KEY]
    engine.dispose()


def test_a_path_still_gets_sqlite(tmp_path):
    engine = make_engine(tmp_path / "local.db")
    assert engine.dialect.name == "sqlite"
    assert not event.contains(engine, "begin", take_write_lock)
    engine.dispose()
