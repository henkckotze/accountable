"""Brings the database's tables up to date with Alembic, from code, when the app starts."""

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, inspect

HERE = Path(__file__).resolve().parent


def alembic_config() -> Config:
    config = Config(str(HERE / "alembic.ini"))
    config.set_main_option("script_location", str(HERE / "migrations"))
    return config


def migrate(engine: Engine) -> bool:
    """Upgrades to the newest version. Returns True if the database was new (no alembic_version table)."""
    with engine.connect() as connection:
        was_new = not inspect(connection).has_table("alembic_version")
    config = alembic_config()
    with engine.connect() as connection:
        connection.execution_options(write=True)
        config.attributes["connection"] = connection
        command.upgrade(config, "head")
        connection.commit()
    return was_new
