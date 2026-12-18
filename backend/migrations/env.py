"""Alembic's environment. The app passes its own connection. The command line uses DATABASE_URL when
it's set, and the local database otherwise. Offline (--sql) prints the SQL for a URL without connecting."""

from alembic import context
from sqlalchemy import Connection

from backend.db import make_engine, psycopg_url
from backend.settings import load_settings
from backend.tables import metadata


def run(connection: Connection) -> None:
    # SQLite can't change most of a table in place; batch mode copies it instead.
    context.configure(connection=connection, target_metadata=metadata, render_as_batch=True, compare_type=True)
    with context.begin_transaction():
        context.run_migrations()


def print_sql(url: str) -> None:
    context.configure(url=psycopg_url(url), literal_binds=True, target_metadata=metadata, render_as_batch=True)
    with context.begin_transaction():
        context.run_migrations()


def run_from_command_line() -> None:
    settings = load_settings()
    engine = make_engine(settings.database_url or settings.db_path)
    with engine.connect() as conn:
        conn.execution_options(write=True)
        run(conn)
        conn.commit()
    engine.dispose()


connection = context.config.attributes.get("connection")
if connection is not None:
    run(connection)
elif context.is_offline_mode():
    print_sql(context.config.attributes.get("url") or load_settings().database_url or "postgresql://")
else:
    run_from_command_line()
