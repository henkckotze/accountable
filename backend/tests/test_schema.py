from datetime import date

import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import insert, inspect, select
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
        "users",
        "pending_users",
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
    with pytest.raises(IntegrityError), write(engine) as conn:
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
    with pytest.raises(IntegrityError), write(engine) as conn:
        conn.execute(contacts.delete().where(contacts.c.id == contact_id))


def test_upgrading_a_database_with_data_keeps_every_record_and_link(tmp_path):
    """SQLite changes a table by copying it. Dropping the old copy with foreign keys on would set links
    to null or fail, so a database from before sign-in must come through the upgrade whole."""
    from alembic import command

    from backend.db import make_engine
    from backend.migrate import alembic_config, migrate
    from backend.sample_data import build_sample
    from backend.tables import search_key

    engine = make_engine(tmp_path / "old.db")
    config = alembic_config()
    with engine.connect() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "0001")
        connection.commit()
    data = build_sample(clock.now())
    with write(engine) as conn:
        for table, rows in ((organizations, data.organizations), (contacts, data.contacts), (deals, data.deals)):
            conn.execute(
                insert(table), [{k: v for k, v in row.items() if k not in ("created_by", "updated_by")} for row in rows]
            )

    def links():
        with engine.connect() as connection:
            return (
                connection.execute(select(contacts.c.id, contacts.c.organization_id).order_by(contacts.c.id)).all(),
                connection.execute(
                    select(deals.c.id, deals.c.organization_id, deals.c.main_contact_id).order_by(deals.c.id)
                ).all(),
            )

    before = links()
    migrate(engine)
    assert links() == before
    assert sum(1 for _, org in before[0] if org is not None) > 70
    # 0003 fills in the search key for the names already there.
    with engine.connect() as connection:
        for table in (organizations, contacts, deals):
            rows = connection.execute(select(table.c.name, table.c.name_key)).all()
            assert rows and all(row.name_key == search_key(row.name) for row in rows), table.name
    engine.dispose()


def _at(tmp_path, revision: str | None):
    from alembic import command

    from backend.db import make_engine
    from backend.migrate import alembic_config

    engine = make_engine(tmp_path / "status.db")
    if revision is not None:
        config = alembic_config()
        with engine.connect() as connection:
            config.attributes["connection"] = connection
            command.upgrade(config, revision)
            connection.commit()
    return engine


def test_status_says_how_the_tables_stand(tmp_path):
    from backend.migrate import migrate, status

    engine = _at(tmp_path, None)
    assert status(engine) == "new"
    engine.dispose()
    engine = _at(tmp_path, "0001")
    assert status(engine) == "behind"
    migrate(engine)
    assert status(engine) == "current"
    with write(engine) as conn:
        conn.exec_driver_sql("UPDATE alembic_version SET version_num = '9999'")
    assert status(engine) == "unknown"
    engine.dispose()


def test_the_status_command_prints_it_for_npm_start(tmp_path, monkeypatch, capsys):
    from backend.migrate import main

    _at(tmp_path, "0001").dispose()
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("ACCOUNTABLE_DB_PATH", str(tmp_path / "status.db"))
    assert main(["status"]) == 0
    assert capsys.readouterr().out == "behind\n"
    assert main([]) == 2


def test_upgrading_to_roles_makes_the_people_already_there_admins_and_gives_the_teammates_their_roles(tmp_path):
    """0004, on a database made at 0003 with a real person and the four teammates in users. The real person's
    address is on the teammates' domain, to show they're matched by user id, not by domain."""
    from sqlalchemy import table

    from backend.migrate import migrate
    from backend.tables import pending_users, users
    from backend.teammates import TEAMMATES

    engine = _at(tmp_path, "0003")
    real_person = "7d3b8f8e-5a3c-4c1e-9f5e-2b6a1c0d9e11"
    users_at_0003 = table(
        "users", *(users.c[name]._copy() for name in ("id", "email", "name", "created_at", "updated_at"))
    )
    now = clock.now()
    with write(engine) as conn:
        conn.execute(
            insert(users_at_0003),
            [
                {
                    "id": real_person,
                    "email": "real@accountable.example",
                    "name": None,
                    "created_at": now,
                    "updated_at": now,
                },
                *(
                    {"id": t.id, "email": t.email, "name": t.name, "created_at": now, "updated_at": now}
                    for t in TEAMMATES
                ),
            ],
        )
    migrate(engine)
    with engine.connect() as connection:
        roles = {
            row.id: (row.role, row.removed_at)
            for row in connection.execute(select(users.c.id, users.c.role, users.c.removed_at))
        }
        assert connection.execute(select(pending_users)).all() == []
    assert roles == {real_person: ("admin", None), **{t.id: (t.role, None) for t in TEAMMATES}}
    engine.dispose()
