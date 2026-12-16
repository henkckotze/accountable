from datetime import date

import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import insert, inspect
from sqlalchemy.exc import IntegrityError

from backend import clock
from backend.db import write
from backend.tables import activities, contacts, deals, events, metadata, organizations
from backend.tests import builders as b


def test_the_migration_gives_exactly_the_tables_in_tables_py(engine):
    with engine.connect() as connection:
        differences = compare_metadata(MigrationContext.configure(connection), metadata)
    assert differences == []
    assert set(inspect(engine).get_table_names()) == {
        "organizations",
        "contacts",
        "deals",
        "activities",
        "events",
        "alembic_version",
    }


def test_foreign_keys_and_wal_are_on_for_every_connection(engine):
    for _ in range(3):
        with engine.connect() as connection:
            assert connection.exec_driver_sql("PRAGMA foreign_keys").scalar() == 1
            assert connection.exec_driver_sql("PRAGMA journal_mode").scalar() == "wal"
            assert connection.exec_driver_sql("PRAGMA busy_timeout").scalar() == 5000


def test_deleting_a_deal_cascades_to_its_activities(engine):
    with write(engine) as conn:
        contact_id = b.contact(conn)
        deal_id = b.deal(conn, contact_id)
        b.activity(conn, deal_id=deal_id)
        conn.execute(deals.delete().where(deals.c.id == deal_id))
        assert conn.execute(activities.select()).all() == []


def test_times_come_back_marked_as_utc(engine):
    with write(engine) as conn:
        contact_id = b.contact(conn)
        row = b.get_contact(conn, contact_id)
    assert row.created_at.utcoffset().total_seconds() == 0


def _refused(engine, table, **values):
    now = clock.now()
    defaults = {"created_at": now, "updated_at": now} if table is not events else {}
    with pytest.raises(IntegrityError):
        with write(engine) as conn:
            conn.execute(insert(table).values(**defaults, **values))


def test_check_constraints_refuse_bad_values(engine):
    with write(engine) as conn:
        contact_id = b.contact(conn)
        deal_id = b.deal(conn, contact_id)
    good_deal = {
        "name": "A deal",
        "main_contact_id": contact_id,
        "stage": "new",
        "value": 100,
        "probability": 10,
        "close_date": date(2027, 1, 1),
        "position": 0,
    }
    _refused(engine, deals, **{**good_deal, "stage": "pending"})
    _refused(engine, deals, **{**good_deal, "value": -1})
    _refused(engine, deals, **{**good_deal, "value": 1_000_000_000})
    _refused(engine, deals, **{**good_deal, "probability": 101})
    _refused(engine, deals, **{**good_deal, "probability": -1})
    _refused(engine, deals, **{**good_deal, "name": "  "})
    _refused(engine, contacts, name="Ann", status="prospect")
    _refused(engine, organizations, name="")

    good_activity = {"type": "note", "description": "Hello", "occurred_at": clock.now()}
    _refused(engine, activities, **{**good_activity, "type": "meeting", "contact_id": contact_id})
    _refused(engine, activities, **good_activity)  # neither contact nor deal
    _refused(engine, activities, **{**good_activity, "contact_id": contact_id, "deal_id": deal_id})  # both
    _refused(engine, activities, **{**good_activity, "contact_id": contact_id, "follow_up_done": True})

    when = clock.now()
    _refused(engine, events, kind="stage_changed", occurred_at=when, from_stage="new", to_stage="won")  # neither
    _refused(
        engine,
        events,
        kind="stage_changed",
        occurred_at=when,
        deal_id=deal_id,
        contact_id=contact_id,
        from_stage="new",
        to_stage="won",
    )
    _refused(engine, events, kind="stage_changed", occurred_at=when, deal_id=deal_id, from_stage="new", to_stage="x")
    _refused(engine, events, kind="note", occurred_at=when, deal_id=deal_id)


def test_a_main_contact_cannot_be_deleted_by_the_database_either(engine):
    with write(engine) as conn:
        contact_id = b.contact(conn)
        b.deal(conn, contact_id)
    with pytest.raises(IntegrityError):
        with write(engine) as conn:
            conn.execute(contacts.delete().where(contacts.c.id == contact_id))
