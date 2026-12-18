"""Search names: name_key on organizations, contacts and deals, for the top bar's search.

name_key is the name in Unicode NFC form, case-folded (as tables.search_key makes it), so search matches the same on
SQLite and Postgres. It's filled in for the rows already there, then required. In offline mode, which only
prints the SQL, there are no rows to fill in.

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-18 17:10:00.000000
"""

import unicodedata
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import context, op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

NAMED_TABLES = ("organizations", "contacts", "deals")
NAME_KEY_LENGTH = 600  # three times the longest name, since case-folding can make a name longer


def search_key(text: str) -> str:
    """As tables.search_key was when this migration was written, so the migration stays the same."""
    return unicodedata.normalize("NFC", text).casefold()


def _fill_in(table_name: str) -> None:
    table = sa.table(table_name, sa.column("id", sa.Integer), sa.column("name", sa.String), sa.column("name_key"))
    connection = op.get_bind()
    rows = connection.execute(sa.select(table.c.id, table.c.name)).all()
    for row in rows:
        connection.execute(sa.update(table).where(table.c.id == row.id).values(name_key=search_key(row.name)))


def upgrade() -> None:
    for table in NAMED_TABLES:
        with op.batch_alter_table(table, schema=None) as batch_op:
            batch_op.add_column(sa.Column("name_key", sa.String(length=NAME_KEY_LENGTH), nullable=True))
        if not context.is_offline_mode():
            _fill_in(table)
        with op.batch_alter_table(table, schema=None) as batch_op:
            batch_op.alter_column("name_key", existing_type=sa.String(length=NAME_KEY_LENGTH), nullable=False)


def downgrade() -> None:
    for table in reversed(NAMED_TABLES):
        with op.batch_alter_table(table, schema=None) as batch_op:
            batch_op.drop_column("name_key")
