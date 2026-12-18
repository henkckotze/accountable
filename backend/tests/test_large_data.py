"""The large data set for the speed tests (spec 8) has its sizes and follows the same rules."""

from collections import Counter

import pytest
from sqlalchemy import func, select

from backend import db
from backend.constants import OPEN_STAGES, STAGES
from backend.sample_data import reset
from backend.tables import activities, contacts, deals, events, organizations
from backend.teammates import TEAMMATES


@pytest.fixture(scope="module")
def large(tmp_path_factory):
    from backend import clock
    from backend.db import make_engine
    from backend.migrate import migrate
    from backend.tests.conftest import TODAY

    clock.set_today(TODAY)
    engine = make_engine(tmp_path_factory.mktemp("large") / "large.db")
    migrate(engine)
    reset(engine, "large")
    yield engine
    engine.dispose()


def test_the_sizes(large):
    with db.read(large) as conn:

        def count(table):
            return conn.execute(select(func.count()).select_from(table)).scalar_one()

        assert count(organizations) == 500
        assert count(contacts) == 2000
        assert count(deals) == 1000
        assert count(activities) == 5000
        stages = Counter(conn.execute(select(deals.c.stage)).scalars())
    open_count = sum(stages[s] for s in OPEN_STAGES)
    assert 350 <= open_count <= 450


def test_the_same_rules(large):
    with db.read(large) as conn:
        all_deals = conn.execute(select(deals)).all()
        status = dict(conn.execute(select(contacts.c.id, contacts.c.status)).all())
        moves = conn.execute(
            select(events).where(events.c.kind == "stage_changed").order_by(events.c.occurred_at, events.c.id)
        ).all()
    assert all(status[d.main_contact_id] == "customer" for d in all_deals if d.stage == "won")
    last_move = {}
    for move in moves:
        last_move[move.deal_id] = move
    for d in all_deals:
        if d.stage != "new":
            assert last_move[d.id].to_stage == d.stage
        if d.stage == "lost":
            assert last_move[d.id].from_stage in OPEN_STAGES
    for stage in STAGES:
        positions = sorted(d.position for d in all_deals if d.stage == stage)
        assert positions == list(range(len(positions)))


def test_added_by_the_same_teammates(large):
    teammates = {t.id for t in TEAMMATES}
    with db.read(large) as conn:
        for table in (organizations, contacts, deals, activities):
            rows = conn.execute(select(table.c.created_by, table.c.updated_by)).all()
            assert {r.created_by for r in rows} == teammates
            assert {r.updated_by for r in rows} <= teammates
            assert 0.2 <= sum(r.updated_by != r.created_by for r in rows) / len(rows) <= 0.45
