"""The sample data has the counts in spec 8 and follows every rule."""

from collections import Counter
from datetime import timedelta
from itertools import pairwise

import pytest
from sqlalchemy import select

from backend import clock, db
from backend.constants import OPEN_STAGES, STAGES
from backend.rules.dashboard import last_12_months
from backend.rules.followups import follow_up_state, is_late
from backend.sample_data import reset
from backend.tables import activities, contacts, deals, events, organizations
from backend.tests.conftest import TODAY, local_client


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
    from backend.settings import Settings

    settings = Settings(db_path=tmp_path / "fresh.db", today=TODAY)
    with local_client(create_app(settings)) as client:
        assert len(client.get("/api/deals").json()) == 75
        org_id = client.get("/api/organizations").json()[0]["id"]
        client.delete(f"/api/organizations/{org_id}")
    with local_client(create_app(settings)) as client:
        assert len(client.get("/api/organizations").json()) == 23
