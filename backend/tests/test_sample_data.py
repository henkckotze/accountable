"""The sample data has the counts in spec 8 and follows every rule."""

from collections import Counter
from datetime import timedelta
from itertools import pairwise

import pytest
from sqlalchemy import insert, select, update
from sqlalchemy.dialects import postgresql

from backend import clock, db
from backend.constants import OPEN_STAGES, STAGES
from backend.rules.dashboard import last_12_months
from backend.rules.followups import follow_up_state, is_late
from backend.sample_data import reset, sequence_resets
from backend.tables import activities, contacts, deals, events, organizations, pending_users, users
from backend.teammates import JORDAN, MAYA, SAM, TEAMMATES
from backend.tests.conftest import TODAY, local_client, settings_for


@pytest.fixture
def sample(engine):
    reset(engine, "sample")
    with db.read(engine) as conn:
        yield {
            "organizations": conn.execute(select(organizations)).all(),
            "contacts": conn.execute(select(contacts)).all(),
            "deals": conn.execute(select(deals)).all(),
            "activities": conn.execute(select(activities)).all(),
            "events": conn.execute(select(events).order_by(events.c.occurred_at, events.c.id)).all(),
        }


def test_the_counts_in_spec_8(sample):
    assert len(sample["organizations"]) == 24
    assert len({o.industry for o in sample["organizations"]}) == 8
    assert sum(1 for o in sample["organizations"] if o.notes) >= 18

    assert len(sample["contacts"]) == 90
    assert Counter(c.status for c in sample["contacts"]) == {"lead": 40, "qualified": 22, "customer": 28}
    assert sum(1 for c in sample["contacts"] if c.organization_id is None) == 8

    stages = Counter(d.stage for d in sample["deals"])
    assert len(sample["deals"]) == 75
    assert stages == {"new": 9, "qualified": 8, "proposal": 7, "negotiation": 6, "won": 30, "lost": 15}
    assert sum(1 for d in sample["deals"] if is_late(d.stage, d.close_date, TODAY)) == 4
    assert all(2_000 <= d.value <= 150_000 for d in sample["deals"])
    hand_set = [d for d in sample["deals"] if d.stage in OPEN_STAGES and d.probability not in (10, 25, 50, 75)]
    assert len(hand_set) == 3


def test_open_deals_close_over_the_next_6_months_apart_from_the_late_ones(sample):
    for d in sample["deals"]:
        if d.stage in OPEN_STAGES and not is_late(d.stage, d.close_date, TODAY):
            assert TODAY <= d.close_date <= TODAY + timedelta(days=183)


def test_won_deals_in_each_of_the_last_12_months(sample):
    months = {(m.year, m.month) for m in last_12_months(TODAY)}
    won = [d for d in sample["deals"] if d.stage == "won"]
    assert {(d.close_date.year, d.close_date.month) for d in won} == months
    lost = [d for d in sample["deals"] if d.stage == "lost"]
    assert all((d.close_date.year, d.close_date.month) in months for d in lost)
    assert all(d.close_date <= TODAY for d in won + lost)


def test_210_activities_and_the_follow_ups(sample):
    assert len(sample["activities"]) == 210
    states = Counter(follow_up_state(a.follow_up_date, a.follow_up_done, TODAY) for a in sample["activities"])
    assert states["overdue"] == 5
    assert states["due_soon"] == 7
    assert states["later"] == 6
    assert states["done"] == 10
    assert Counter(a.type for a in sample["activities"]).keys() == {"note", "call", "email"}


def test_every_deal_has_activities_and_most_contacts_do(sample):
    deal_ids = {a.deal_id for a in sample["activities"] if a.deal_id}
    assert deal_ids == {d.id for d in sample["deals"]}
    on_contacts = {a.contact_id for a in sample["activities"] if a.contact_id}
    main_contacts = {d.main_contact_id for d in sample["deals"]}
    assert len(on_contacts | main_contacts) >= 80


def test_every_won_deals_contact_is_a_customer(sample):
    status = {c.id: c.status for c in sample["contacts"]}
    assert all(status[d.main_contact_id] == "customer" for d in sample["deals"] if d.stage == "won")
    became = [e for e in sample["events"] if e.kind == "became_customer"]
    assert sorted(e.contact_id for e in became) == sorted(c.id for c in sample["contacts"] if c.status == "customer")


def test_every_lost_deal_has_a_stage_it_was_lost_from(sample):
    for d in (d for d in sample["deals"] if d.stage == "lost"):
        moves = [e for e in sample["events"] if e.deal_id == d.id and e.to_stage == "lost"]
        assert moves and moves[-1].from_stage in OPEN_STAGES


def test_each_deals_history_ends_at_its_stage(sample):
    for d in sample["deals"]:
        moves = [e for e in sample["events"] if e.kind == "stage_changed" and e.deal_id == d.id]
        if d.stage == "new":
            assert moves == []
            continue
        assert moves, d.name
        assert moves[0].from_stage == "new"
        assert moves[-1].to_stage == d.stage
        for before, after in pairwise(moves):
            assert before.to_stage == after.from_stage
            assert before.occurred_at <= after.occurred_at
        assert d.created_at <= moves[0].occurred_at


def test_board_positions_are_numbered_from_0_in_each_column(sample):
    for stage in STAGES:
        positions = sorted(d.position for d in sample["deals"] if d.stage == stage)
        assert positions == list(range(len(positions)))


def test_every_email_and_website_uses_example(sample):
    assert all(o.website.endswith(".example") for o in sample["organizations"])
    assert all(c.email.endswith(".example") for c in sample["contacts"] if c.email)


def test_nothing_happens_in_the_future(sample):
    now = clock.now()
    assert all(a.occurred_at <= now for a in sample["activities"])
    assert all(e.occurred_at <= now for e in sample["events"])
    assert all(d.created_at <= now for d in sample["deals"])


def test_each_deals_main_contact_usually_belongs_to_its_organization(sample):
    org_of = {c.id: c.organization_id for c in sample["contacts"]}
    assert all(d.organization_id == org_of[d.main_contact_id] for d in sample["deals"])


def test_two_loads_on_the_same_day_give_the_same_data(engine):
    def snapshot():
        reset(engine, "sample")
        with db.read(engine) as conn:
            skip = {"created_at", "updated_at", "occurred_at"}
            return {
                t.name: [
                    {k: v for k, v in row._mapping.items() if k not in skip}
                    for row in conn.execute(select(t).order_by(t.c.id))
                ]
                for t in (organizations, contacts, deals, activities, events)
            }

    assert snapshot() == snapshot()


def test_a_new_database_starts_with_the_sample_data_and_an_existing_one_keeps_its_data(tmp_path):
    from backend.main import create_app

    settings = settings_for(tmp_path / "fresh.db")
    with local_client(create_app(settings)) as client:
        assert len(client.get("/api/deals").json()) == 75
        org_id = client.get("/api/organizations").json()[0]["id"]
        client.delete(f"/api/organizations/{org_id}")
    with local_client(create_app(settings)) as client:
        assert len(client.get("/api/organizations").json()) == 23


def _who_added(rows) -> tuple[set, float]:
    teammates = {t.id for t in TEAMMATES}
    assert all(r.created_by in teammates and r.updated_by in teammates for r in rows)
    changed_by_another = [r for r in rows if r.updated_by != r.created_by]
    assert all(r.updated_at > r.created_at for r in changed_by_another)
    return {r.created_by for r in rows}, len(changed_by_another) / len(rows)


@pytest.mark.parametrize("kind", ["organizations", "contacts", "deals", "activities"])
def test_a_teammate_added_every_record_and_about_a_third_were_changed_by_another(sample, kind):
    added_by, changed_share = _who_added(sample[kind])
    assert added_by == {t.id for t in TEAMMATES}
    assert 0.2 <= changed_share <= 0.45


def test_the_teammates_are_put_back_with_their_roles_and_everyone_else_is_kept(engine):
    alex = {"id": "7d3b8f8e-5a3c-4c1e-9f5e-2b6a1c0d9e11", "email": "alex@team.example", "name": "Alex"}
    now = clock.now()
    with db.write(engine) as conn:
        conn.execute(insert(users).values(**alex, role="read_write", removed_at=now, created_at=now, updated_at=now))
        conn.execute(
            update(users).where(users.c.id == JORDAN.id).values(name="Jordan Lee", role="admin", removed_at=now)
        )
        conn.execute(update(users).where(users.c.id == SAM.id).values(role="read_only"))
        conn.execute(
            insert(pending_users).values(
                email="Jo@Example.com", email_key="jo@example.com", role="admin", created_by=MAYA.id, created_at=now
            )
        )
    reset(engine, "sample")
    with db.read(engine) as conn:
        found = {r.id: (r.email, r.name, r.role, r.removed_at is not None) for r in conn.execute(select(users))}
        pending = [(r.email, r.role) for r in conn.execute(select(pending_users))]
    assert found[alex["id"]] == ("alex@team.example", "Alex", "read_write", True)
    assert {t.id: (t.email, t.name, t.role, False) for t in TEAMMATES}.items() <= found.items()
    assert pending == [("Jo@Example.com", "admin")]


def test_on_postgres_each_id_sequence_moves_past_the_ids_the_data_sets():
    compiled = [statement.compile(dialect=postgresql.dialect()) for statement in sequence_resets()]
    tables = [c.params["pg_get_serial_sequence_1"] for c in compiled]
    assert sorted(tables) == ["activities", "contacts", "deals", "events", "organizations"]
    for table, sql in zip(tables, compiled, strict=True):
        text = str(sql)
        assert text.startswith("SELECT setval(pg_get_serial_sequence(")
        assert f"coalesce(max({table}.id), " in text and text.endswith(f"false) AS setval_1 \nFROM {table}")
        assert sorted(map(str, sql.params.values())) == sorted(["0", "1", "id", table])
