"""The database engines: SQLite on a developer's computer and in the tests, Postgres on Supabase."""

from collections.abc import Generator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from sqlalchemy import Connection, DateTime, Engine, Table, create_engine, event, func, insert, select
from sqlalchemy.types import TypeDecorator


class UTCDateTime(TypeDecorator):
    """Stores times in UTC without a zone, and hands them back marked as UTC."""

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            raise ValueError("Times must carry a time zone before they're stored")
        return value.astimezone(UTC).replace(tzinfo=None)

    def process_result_value(self, value: datetime | None, dialect) -> datetime | None:
        if value is None:
            return None
        return value.replace(tzinfo=UTC)


POSTGRES_SCHEMES = ("postgresql+psycopg://", "postgresql://", "postgres://")
# Any fixed number will do: every write transaction on Postgres waits for this one lock first.
WRITE_LOCK_KEY = 20261215


def is_postgres_url(target: Path | str) -> bool:
    return isinstance(target, str) and target.startswith(POSTGRES_SCHEMES)


def make_engine(target: Path | str) -> Engine:
    """A Postgres URL (DATABASE_URL) gets a Postgres engine. Anything else is the path of a SQLite file."""
    if is_postgres_url(target):
        return _postgres_engine(str(target))
    return _sqlite_engine(Path(target))


def _sqlite_engine(path: Path) -> Engine:
    path.parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(f"sqlite:///{path}", connect_args={"check_same_thread": False})

    @event.listens_for(engine, "connect")
    def _on_connect(dbapi_connection, _record) -> None:
        # Take over transactions from Python's sqlite3, so BEGIN is ours (see _on_begin).
        dbapi_connection.isolation_level = None
        cursor = dbapi_connection.cursor()
        # SQLite ignores foreign keys unless each connection turns them on.
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.execute("PRAGMA busy_timeout=5000")
        cursor.close()

    @event.listens_for(engine, "begin")
    def _on_begin(connection: Connection) -> None:
        # A write takes the write lock at the start, so a read-then-write never meets a stale snapshot.
        if connection.get_execution_options().get("write"):
            connection.exec_driver_sql("BEGIN IMMEDIATE")
        else:
            connection.exec_driver_sql("BEGIN")

    return engine


def psycopg_url(url: str) -> str:
    """The URL with the driver SQLAlchemy should use, psycopg 3, whichever scheme Supabase gave it."""
    scheme = next(s for s in POSTGRES_SCHEMES if url.startswith(s))
    return "postgresql+psycopg://" + url.removeprefix(scheme)


def _postgres_engine(url: str) -> Engine:
    """Supabase's session pooler: few connections on the free plan, closed while Render sleeps."""
    engine = create_engine(
        psycopg_url(url),
        pool_size=3,
        max_overflow=2,
        pool_pre_ping=True,
        # No prepared statements, so the transaction pooler's address works too.
        connect_args={"prepare_threshold": None},
    )
    event.listen(engine, "begin", take_write_lock)
    return engine


def take_write_lock(connection: Connection) -> None:
    """Writes run one at a time on Postgres, as they do on SQLite, so two moves on the board can't
    interleave and give two cards the same position. The lock ends with the transaction."""
    if connection.get_execution_options().get("write"):
        connection.execute(select(func.pg_advisory_xact_lock(WRITE_LOCK_KEY)))


@contextmanager
def write(engine: Engine) -> Generator[Connection]:
    """One transaction that changes data: committed at the end, rolled back on an error."""
    with engine.connect() as connection:
        connection.execution_options(write=True)
        with connection.begin():
            yield connection


@contextmanager
def read(engine: Engine) -> Generator[Connection]:
    """One transaction that only reads, so every query sees the same data."""
    with engine.connect() as connection, connection.begin():
        yield connection


def insert_row(conn: Connection, table: Table, /, **values: Any) -> int:
    """Adds one row and returns its id."""
    return conn.execute(insert(table).values(**values).returning(table.c.id)).scalar_one()
