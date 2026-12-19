"""Roles: a role and removed_at on users, and pending_users for people an admin has added who haven't
signed in yet (RBAC.md).

Everyone already in users becomes an admin, so nobody using Accountable is locked out, except the sample
data's made-up teammates, who get their fixed roles. They're matched by their fixed user ids, copied here
so the migration stays the same, never by their email domain, so a real person can't be taken for one.

On Postgres, pending_users gets row-level security, as every other table has.

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-19 10:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

import backend.db

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ROLES_CHECK = "role IN ('admin', 'read_write', 'read_only')"
# The made-up teammates' user ids and fixed roles, as backend/teammates.py had them when this was written.
TEAMMATE_ROLES = {
    "00000000-0000-4000-a000-000000000001": "admin",  # Maya Ortiz
    "00000000-0000-4000-a000-000000000002": "read_write",  # Sam Patel
    "00000000-0000-4000-a000-000000000003": "read_only",  # Priya Nair
    "00000000-0000-4000-a000-000000000004": "read_only",  # jordan@accountable.example
}


def _give_roles() -> None:
    """Statements, not reads, so offline mode prints them too."""
    users = sa.table("users", sa.column("id", sa.String), sa.column("role", sa.String))
    op.execute(sa.update(users).values(role="admin"))
    for user_id, role in TEAMMATE_ROLES.items():
        op.execute(sa.update(users).where(users.c.id == user_id).values(role=role))


def upgrade() -> None:
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.add_column(sa.Column("role", sa.String(length=20), nullable=True))
        batch_op.add_column(sa.Column("removed_at", backend.db.UTCDateTime(), nullable=True))
    _give_roles()
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.alter_column("role", existing_type=sa.String(length=20), nullable=False)
        batch_op.create_check_constraint(op.f("ck_users_role"), ROLES_CHECK)

    op.create_table(
        "pending_users",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("email_key", sa.String(length=320), nullable=False),
        sa.Column("role", sa.String(length=20), nullable=False),
        sa.Column("created_by", sa.String(length=36), nullable=False),
        sa.Column("created_at", backend.db.UTCDateTime(), nullable=False),
        sa.CheckConstraint(ROLES_CHECK, name=op.f("ck_pending_users_role")),
        sa.ForeignKeyConstraint(
            ["created_by"], ["users.id"], name=op.f("fk_pending_users_created_by_users"), ondelete="RESTRICT"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_pending_users")),
        sa.UniqueConstraint("email_key", name=op.f("uq_pending_users_email_key")),
    )
    with op.batch_alter_table("pending_users", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_pending_users_created_by"), ["created_by"], unique=False)
    if op.get_context().dialect.name == "postgresql":
        op.execute("ALTER TABLE pending_users ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("pending_users")
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.drop_constraint(op.f("ck_users_role"), type_="check")
        batch_op.drop_column("removed_at")
        batch_op.drop_column("role")
