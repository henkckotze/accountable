"""People: the users table, and who added and last changed each organization, contact, deal and activity.

On Postgres, it also turns on row-level security for every table, with no policies, so Supabase's Data
API gives the publishable key nothing. The backend connects as the tables' owner, which it doesn't limit.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-18 15:53:24.716048
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

import backend.db

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

RECORD_TABLES = ("organizations", "contacts", "deals", "activities")
EVERY_TABLE = ("alembic_version", "users", *RECORD_TABLES, "events")
WHO = ("created_by", "updated_by")


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=True),
        sa.Column("created_at", backend.db.UTCDateTime(), nullable=False),
        sa.Column("updated_at", backend.db.UTCDateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_users")),
    )
    for table in RECORD_TABLES:
        with op.batch_alter_table(table, schema=None) as batch_op:
            for column in WHO:
                batch_op.add_column(sa.Column(column, sa.String(length=36), nullable=True))
                batch_op.create_index(batch_op.f(f"ix_{table}_{column}"), [column], unique=False)
                batch_op.create_foreign_key(
                    batch_op.f(f"fk_{table}_{column}_users"), "users", [column], ["id"], ondelete="RESTRICT"
                )
    if op.get_context().dialect.name == "postgresql":
        for table in EVERY_TABLE:
            op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    for table in RECORD_TABLES:
        with op.batch_alter_table(table, schema=None) as batch_op:
            for column in WHO:
                batch_op.drop_constraint(batch_op.f(f"fk_{table}_{column}_users"), type_="foreignkey")
                batch_op.drop_index(batch_op.f(f"ix_{table}_{column}"))
                batch_op.drop_column(column)
    op.drop_table("users")
