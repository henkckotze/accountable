"""The migrations' SQL for Postgres, printed without a database (Alembic's offline mode)."""

import io
import re

import pytest
from alembic import command

from backend.migrate import alembic_config
from backend.tables import metadata


@pytest.fixture(scope="module")
def postgres_sql() -> str:
    config = alembic_config()
    config.output_buffer = io.StringIO()
    config.attributes["url"] = "postgresql://"
    command.upgrade(config, "head", sql=True)
    return config.output_buffer.getvalue()


def test_row_level_security_is_on_for_every_table(postgres_sql):
    tables = {*metadata.tables, "alembic_version"}
    secured = set(re.findall(r"ALTER TABLE (\w+) ENABLE ROW LEVEL SECURITY", postgres_sql))
    assert secured == tables


def test_no_boolean_is_compared_with_or_defaulted_to_a_number(postgres_sql):
    assert "follow_up_done BOOLEAN DEFAULT false NOT NULL" in postgres_sql
    assert "NOT follow_up_done" in postgres_sql
    assert not re.search(r"follow_up_done\s*=\s*0", postgres_sql)
    assert not re.search(r"BOOLEAN DEFAULT '?0", postgres_sql)


def test_the_who_added_columns_point_to_users(postgres_sql):
    for table in ("organizations", "contacts", "deals", "activities"):
        for column in ("created_by", "updated_by"):
            assert f"FOREIGN KEY({column}) REFERENCES users (id) ON DELETE RESTRICT" in postgres_sql
            assert f"CREATE INDEX ix_{table}_{column} ON {table} ({column})" in postgres_sql
