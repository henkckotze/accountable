"""Brings the database's tables up to date with Alembic, from code, when the app starts.

python -m backend.migrate status prints how the database's tables stand against this version's, which
npm start reads before it starts the backend on the team's database.
"""

import sys
from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import Connection, Engine, inspect

HERE = Path(__file__).resolve().parent

NEW, CURRENT, BEHIND, UNKNOWN = "new", "current", "behind", "unknown"


def alembic_config() -> Config:
    config = Config(str(HERE / "alembic.ini"))
    config.set_main_option("script_location", str(HERE / "migrations"))
    return config


def migrate(engine: Engine) -> bool:
    """Upgrades to the newest version. Returns True if the database was new (no alembic_version table)."""
    with engine.connect() as connection:
        was_new = not inspect(connection).has_table("alembic_version")
    config = alembic_config()
    with engine.connect() as connection, _sqlite_foreign_keys_off(connection):
        connection.execution_options(write=True)
        with connection.begin():
            config.attributes["connection"] = connection
            command.upgrade(config, "head")
            _check_links(connection)
    return was_new


@contextmanager
def _sqlite_foreign_keys_off(connection: Connection) -> Generator[None]:
    """SQLite changes a table by copying it and dropping the old copy. With foreign keys on, the drop would
    set links to null or fail, so migrations run with them off (SQLite's own advice), and every link is
    checked before the changes are committed. The setting only takes effect outside a transaction."""
    if connection.dialect.name != "sqlite":
        yield
        return
    sqlite = connection.connection.driver_connection
    if sqlite is None:
        raise RuntimeError("The database connection is closed")
    sqlite.execute("PRAGMA foreign_keys=OFF")
    try:
        yield
    finally:
        sqlite.execute("PRAGMA foreign_keys=ON")


def _check_links(connection: Connection) -> None:
    if connection.dialect.name == "sqlite" and connection.exec_driver_sql("PRAGMA foreign_key_check").first():
        raise RuntimeError("The migration left links to records that don't exist, so nothing was changed")


def status(engine: Engine) -> str:
    """new (no tables yet), current, behind (an older version this one can update), or unknown (a version
    this one doesn't know, such as a newer branch's)."""
    with engine.connect() as connection:
        found = set(MigrationContext.configure(connection).get_current_heads())
    scripts = ScriptDirectory.from_config(alembic_config())
    if not found:
        return NEW
    if found == set(scripts.get_heads()):
        return CURRENT
    known = {script.revision for script in scripts.walk_revisions()}
    return BEHIND if found <= known else UNKNOWN


def main(argv: list[str]) -> int:
    from backend.db import make_engine
    from backend.settings import load_settings

    if argv != ["status"]:
        print("Usage: python -m backend.migrate status", file=sys.stderr)
        return 2
    settings = load_settings()
    engine = make_engine(settings.database_url or settings.db_path)
    try:
        print(status(engine))
    finally:
        engine.dispose()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
