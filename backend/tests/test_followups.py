from datetime import timedelta

from backend.rules.followups import followups
from backend.tests import builders as b
from backend.tests.conftest import TODAY


def _day(n: int):
    return TODAY + timedelta(days=n)


def test_overdue_and_due_soon_at_the_edges(conn):
    contact_id = b.contact(conn)
    yesterday = b.activity(conn, contact_id=contact_id, follow_up_date=_day(-1))
    today = b.activity(conn, contact_id=contact_id, follow_up_date=_day(0))
    day1 = b.activity(conn, contact_id=contact_id, follow_up_date=_day(1))
    day7 = b.activity(conn, contact_id=contact_id, follow_up_date=_day(7))
    b.activity(conn, contact_id=contact_id, follow_up_date=_day(8))  # later: not shown
    b.activity(conn, contact_id=contact_id)  # no follow-up

    result = followups(conn, TODAY)
    assert [f["id"] for f in result["overdue"]] == [yesterday]
    assert [f["id"] for f in result["due_soon"]] == [today, day1, day7]


def test_done_follow_ups_are_not_shown(conn):
    contact_id = b.contact(conn)
    b.activity(conn, contact_id=contact_id, follow_up_date=_day(-3), follow_up_done=True)
    b.activity(conn, contact_id=contact_id, follow_up_date=_day(2), follow_up_done=True)
    result = followups(conn, TODAY)
    assert result == {"overdue": [], "due_soon": []}


def test_overdue_is_oldest_first_and_due_soon_is_soonest_first(conn):
    contact_id = b.contact(conn)
    o2 = b.activity(conn, contact_id=contact_id, follow_up_date=_day(-2))
    o9 = b.activity(conn, contact_id=contact_id, follow_up_date=_day(-9))
    o5 = b.activity(conn, contact_id=contact_id, follow_up_date=_day(-5))
    s6 = b.activity(conn, contact_id=contact_id, follow_up_date=_day(6))
    s0 = b.activity(conn, contact_id=contact_id, follow_up_date=_day(0))
    s3 = b.activity(conn, contact_id=contact_id, follow_up_date=_day(3))
    result = followups(conn, TODAY)
    assert [f["id"] for f in result["overdue"]] == [o9, o5, o2]
    assert [f["id"] for f in result["due_soon"]] == [s0, s3, s6]


def test_each_follow_up_names_the_contact_or_deal_it_relates_to(conn):
    contact_id = b.contact(conn, name="Grace Mensah")
    deal_id = b.deal(conn, contact_id, name="Reception kiosks")
    on_deal = b.activity(conn, deal_id=deal_id, type="call", follow_up_date=_day(1))
    on_contact = b.activity(conn, contact_id=contact_id, type="email", follow_up_date=_day(2))
    items = {f["id"]: f for f in followups(conn, TODAY)["due_soon"]}
    assert items[on_deal]["deal"] == {"id": deal_id, "name": "Reception kiosks"}
    assert items[on_deal]["contact"] is None
    assert items[on_contact]["contact"] == {"id": contact_id, "name": "Grace Mensah"}
    assert items[on_contact]["type"] == "email"
