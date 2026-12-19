"""The tables in architecture.md (Database tables), in SQLAlchemy Core."""

import unicodedata

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    false,
)

from backend.constants import (
    ACTIVITY_TYPES,
    CONTACT_STATUSES,
    EVENT_KINDS,
    MAX_NAME,
    MAX_TEXT,
    MAX_VALUE,
    ROLES,
    STAGES,
)
from backend.db import UTCDateTime

# Case-folding can make a name longer, such as "ß" to "ss", and never more than three times as long.
NAME_KEY_LENGTH = 3 * MAX_NAME


def search_key(text: str) -> str:
    """What the top bar's search matches against: the text in Unicode NFC form, case-folded, so "é" finds
    "É" and any letter matches the same on SQLite and Postgres (common.md, Search)."""
    return unicodedata.normalize("NFC", text).casefold()


def email_key(email: str) -> str:
    """What email addresses are matched by: lower case, without spaces at either end, so "Jo@Example.com "
    finds jo@example.com (RBAC.md, Who gets which role)."""
    return email.strip().lower()


def with_name_key(values: dict) -> dict:
    """The values with `name_key` set from `name`, when they set a name. Every insert or update of an
    organization's, contact's or deal's name goes through this, so the key never falls out of step."""
    return {**values, "name_key": search_key(values["name"])} if "name" in values else values


def _name_key() -> Column:
    return Column("name_key", String(NAME_KEY_LENGTH), nullable=False)


# Named constraints, so Alembic can change them later on SQLite.
metadata = MetaData(
    naming_convention={
        "ix": "ix_%(table_name)s_%(column_0_N_name)s",
        "uq": "uq_%(table_name)s_%(column_0_N_name)s",
        "ck": "ck_%(table_name)s_%(constraint_name)s",
        "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
        "pk": "pk_%(table_name)s",
    }
)


def _one_of(column: str, values: tuple[str, ...]) -> str:
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


def _timestamps() -> list[Column]:
    return [
        Column("created_at", UTCDateTime(), nullable=False),
        Column("updated_at", UTCDateTime(), nullable=False),
    ]


# A Supabase user id is a UUID, such as 3f0e6a52-8c1d-4b7a-9e2f-5d4c3b2a1f00.
USER_ID_LENGTH = 36


def _who_added() -> list:
    """Who added the record and who last changed it. Null only on records from before sign-in came."""
    return [
        Column("created_by", String(USER_ID_LENGTH), ForeignKey("users.id", ondelete="RESTRICT")),
        Column("updated_by", String(USER_ID_LENGTH), ForeignKey("users.id", ondelete="RESTRICT")),
        Index(None, "created_by"),
        Index(None, "updated_by"),
    ]


EMAIL_LENGTH = 320
ROLE_LENGTH = 20

users = Table(
    "users",
    metadata,
    Column("id", String(USER_ID_LENGTH), primary_key=True),
    Column("email", String(EMAIL_LENGTH), nullable=False),
    Column("name", String(MAX_NAME)),
    Column("role", String(ROLE_LENGTH), nullable=False),
    # Set when an admin deletes the person on the Users page. The row stays, so their name stays on their records.
    Column("removed_at", UTCDateTime()),
    *_timestamps(),
    CheckConstraint(_one_of("role", ROLES), name="role"),
)

# People an admin has added on the Users page who haven't signed in yet (RBAC.md, Who gets which role).
pending_users = Table(
    "pending_users",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("email", String(EMAIL_LENGTH), nullable=False),
    # The address in lower case, without spaces at either end, which a first sign-in is matched by.
    Column("email_key", String(EMAIL_LENGTH), nullable=False, unique=True),
    Column("role", String(ROLE_LENGTH), nullable=False),
    Column("created_by", String(USER_ID_LENGTH), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
    Column("created_at", UTCDateTime(), nullable=False),
    CheckConstraint(_one_of("role", ROLES), name="role"),
    Index(None, "created_by"),
)

organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(MAX_NAME), nullable=False),
    _name_key(),
    Column("website", String(2000)),
    Column("industry", String(MAX_NAME)),
    Column("notes", Text),
    *_timestamps(),
    *_who_added(),
    CheckConstraint("length(trim(name)) > 0", name="name_not_blank"),
    CheckConstraint(f"notes IS NULL OR length(notes) <= {MAX_TEXT}", name="notes_length"),
)

contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(MAX_NAME), nullable=False),
    _name_key(),
    Column("email", String(320)),
    Column("phone", String(MAX_NAME)),
    Column("job_title", String(MAX_NAME)),
    Column("organization_id", Integer, ForeignKey("organizations.id", ondelete="SET NULL")),
    Column("status", String(20), nullable=False),
    *_timestamps(),
    *_who_added(),
    CheckConstraint("length(trim(name)) > 0", name="name_not_blank"),
    CheckConstraint(_one_of("status", CONTACT_STATUSES), name="status"),
    Index(None, "organization_id"),
)

deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(MAX_NAME), nullable=False),
    _name_key(),
    Column("organization_id", Integer, ForeignKey("organizations.id", ondelete="SET NULL")),
    Column("main_contact_id", Integer, ForeignKey("contacts.id", ondelete="RESTRICT"), nullable=False),
    Column("stage", String(20), nullable=False),
    Column("value", Integer, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", Date, nullable=False),
    Column("position", Integer, nullable=False),
    *_timestamps(),
    *_who_added(),
    CheckConstraint("length(trim(name)) > 0", name="name_not_blank"),
    CheckConstraint(_one_of("stage", STAGES), name="stage"),
    CheckConstraint(f"value BETWEEN 0 AND {MAX_VALUE}", name="value_range"),
    CheckConstraint("probability BETWEEN 0 AND 100", name="probability_range"),
    Index(None, "organization_id"),
    Index(None, "main_contact_id"),
    Index(None, "stage", "position"),
)

activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("type", String(20), nullable=False),
    Column("contact_id", Integer, ForeignKey("contacts.id", ondelete="CASCADE")),
    Column("deal_id", Integer, ForeignKey("deals.id", ondelete="CASCADE")),
    Column("description", Text, nullable=False),
    Column("occurred_at", UTCDateTime(), nullable=False),
    Column("follow_up_date", Date),
    Column("follow_up_done", Boolean(create_constraint=False), nullable=False, server_default=false()),
    *_timestamps(),
    *_who_added(),
    CheckConstraint(_one_of("type", ACTIVITY_TYPES), name="type"),
    CheckConstraint(f"length(trim(description)) > 0 AND length(description) <= {MAX_TEXT}", name="description_length"),
    CheckConstraint("(contact_id IS NULL) <> (deal_id IS NULL)", name="contact_or_deal"),
    CheckConstraint("follow_up_date IS NOT NULL OR NOT follow_up_done", name="done_needs_follow_up"),
    Index(None, "contact_id"),
    Index(None, "deal_id"),
    Index(None, "follow_up_date"),
    Index(None, "occurred_at"),
)

events = Table(
    "events",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("kind", String(30), nullable=False),
    Column("deal_id", Integer, ForeignKey("deals.id", ondelete="CASCADE")),
    Column("contact_id", Integer, ForeignKey("contacts.id", ondelete="CASCADE")),
    Column("from_stage", String(20)),
    Column("to_stage", String(20)),
    Column("deal_name", String(MAX_NAME)),
    Column("occurred_at", UTCDateTime(), nullable=False),
    CheckConstraint(_one_of("kind", EVENT_KINDS), name="kind"),
    CheckConstraint("(contact_id IS NULL) <> (deal_id IS NULL)", name="contact_or_deal"),
    CheckConstraint(
        "(kind = 'stage_changed' AND deal_id IS NOT NULL AND from_stage IS NOT NULL AND to_stage IS NOT NULL)"
        " OR (kind = 'became_customer' AND contact_id IS NOT NULL AND deal_name IS NOT NULL)",
        name="kind_fields",
    ),
    CheckConstraint(
        f"(from_stage IS NULL OR {_one_of('from_stage', STAGES)}) AND (to_stage IS NULL OR {_one_of('to_stage', STAGES)})",
        name="stages",
    ),
    Index(None, "deal_id"),
    Index(None, "contact_id"),
    Index(None, "occurred_at"),
)
