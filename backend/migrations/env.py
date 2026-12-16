"""Alembic's environment. The app passes its own connection; the command line uses the settings."""

from alembic import context
from sqlalchemy import Connection

from backend.db import make_engine
from backend.settings import load_settings
from backend.tables import metadata


def run(connection: Connection) -> None:
    context.configure(
        connection=connection,
        target_metadata=metadata,
        # SQLite can't change most of a table in place; batch mode copies it instead.
        render_as_batch=True,
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


connection = context.config.attributes.get("connection")
if connection is not None:
    run(connection)
else:
    engine = make_engine(load_settings().db_path)
    with engine.connect() as conn:
        conn.execution_options(write=True)
        run(conn)
        conn.commit()
    engine.dispose()
