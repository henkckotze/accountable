"""The database engine: SQLite with foreign keys on, write-ahead logging and a busy timeout."""

from collections.abc import Generator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from sqlalchemy import Connection, DateTime, Engine, Table, create_engine, event, insert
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


def make_engine(path: Path) -> Engine:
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
