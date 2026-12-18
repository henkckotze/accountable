from backend.rules import positions
from backend.rules.stages import change_stage
from backend.teammates import MAYA
from backend.tests import builders as b


def _column(conn, stage):
    return positions.column_ids(conn, stage)


def _numbers(conn, stage):
    return [b.get_deal(conn, i).position for i in _column(conn, stage)]


def _board(conn, contact_id, stage, count):
    """Deals d0, d1, ... at positions 0, 1, ... in the stage's column."""
    return [b.deal(conn, contact_id, name=f"{stage} {i}", stage=stage, position=i) for i in range(count)]


def test_moving_down_within_a_column(conn):
    a, c1, c2, c3 = _board(conn, b.contact(conn), "new", 4)
    positions.place(conn, a, "new", "new", 2)
    assert _column(conn, "new") == [c1, c2, a, c3]
    assert _numbers(conn, "new") == [0, 1, 2, 3]


def test_moving_up_within_a_column(conn):
    d0, d1, d2, d3 = _board(conn, b.contact(conn), "new", 4)
    positions.place(conn, d3, "new", "new", 1)
    assert _column(conn, "new") == [d0, d3, d1, d2]
    assert _numbers(conn, "new") == [0, 1, 2, 3]


def test_moving_between_columns_numbers_both_from_zero(conn):
    contact_id = b.contact(conn)
    n0, n1, n2 = _board(conn, contact_id, "new", 3)
    p0, p1 = _board(conn, contact_id, "proposal", 2)
    change_stage(conn, n1, "proposal", by=MAYA.id)
    positions.place(conn, n1, "new", "proposal", 1)
    assert _column(conn, "new") == [n0, n2]
    assert _column(conn, "proposal") == [p0, n1, p1]
    assert _numbers(conn, "new") == [0, 1]
    assert _numbers(conn, "proposal") == [0, 1, 2]


def test_moving_into_an_empty_column(conn):
    n0, _n1 = _board(conn, b.contact(conn), "new", 2)
    change_stage(conn, n0, "won", by=MAYA.id)
    positions.place(conn, n0, "new", "won", 0)
    assert _column(conn, "won") == [n0]
    assert _numbers(conn, "won") == [0]
    assert _numbers(conn, "new") == [0]


def test_an_index_past_the_end_puts_the_deal_last(conn):
    contact_id = b.contact(conn)
    n0, _n1 = _board(conn, contact_id, "new", 2)
    q0, q1 = _board(conn, contact_id, "qualified", 2)
    change_stage(conn, n0, "qualified", by=MAYA.id)
    positions.place(conn, n0, "new", "qualified", 99)
    assert _column(conn, "qualified") == [q0, q1, n0]
    positions.place(conn, q0, "qualified", "qualified", 50)
    assert _column(conn, "qualified") == [q1, n0, q0]
    assert _numbers(conn, "qualified") == [0, 1, 2]


def test_a_new_deal_goes_to_the_top(conn):
    contact_id = b.contact(conn)
    d0, d1 = _board(conn, contact_id, "proposal", 2)
    newest = b.deal(conn, contact_id, stage="proposal")  # placed with put_on_top
    assert _column(conn, "proposal") == [newest, d0, d1]
    assert _numbers(conn, "proposal") == [0, 1, 2]


def test_a_stage_changed_in_the_edit_form_goes_to_the_top_of_its_new_column(conn):
    contact_id = b.contact(conn)
    n0, n1 = _board(conn, contact_id, "new", 2)
    q0, q1 = _board(conn, contact_id, "qualified", 2)
    change_stage(conn, n1, "qualified", by=MAYA.id)
    positions.put_on_top(conn, n1, "new", "qualified")
    assert _column(conn, "qualified") == [n1, q0, q1]
    assert _column(conn, "new") == [n0]


def test_a_move_within_a_column_changes_nothing_but_the_place(conn):
    d0, _d1, _d2 = _board(conn, b.contact(conn), "negotiation", 3)
    before = b.get_deal(conn, d0)
    positions.place(conn, d0, "negotiation", "negotiation", 2)
    after = b.get_deal(conn, d0)
    assert after.position == 2
    assert (after.stage, after.probability, after.close_date) == (before.stage, before.probability, before.close_date)
    assert b.events_of(conn) == []


def test_deleting_a_deal_closes_the_gap(conn):
    from backend.rules.deletes import delete_deal

    d0, d1, d2 = _board(conn, b.contact(conn), "new", 3)
    delete_deal(conn, d1)
    assert _column(conn, "new") == [d0, d2]
    assert _numbers(conn, "new") == [0, 1]
