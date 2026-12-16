"""Board positions: each deal has a whole-number place in its stage's column, numbered from 0."""

from sqlalchemy import Connection, bindparam, select, update

from backend.tables import deals


def column_ids(conn: Connection, stage: str, exclude: int | None = None) -> list[int]:
    query = select(deals.c.id).where(deals.c.stage == stage).order_by(deals.c.position, deals.c.id)
    if exclude is not None:
        query = query.where(deals.c.id != exclude)
    return list(conn.execute(query).scalars())


def renumber(conn: Connection, ids: list[int]) -> None:
    """Numbers the deals 0, 1, 2 ... in the given order, writing only the places that change."""
    if not ids:
        return
    current = dict(conn.execute(select(deals.c.id, deals.c.position).where(deals.c.id.in_(ids))).all())
    changes = [{"b_id": deal_id, "b_position": i} for i, deal_id in enumerate(ids) if current.get(deal_id) != i]
    if changes:
        conn.execute(
            update(deals).where(deals.c.id == bindparam("b_id")).values(position=bindparam("b_position")),
            changes,
        )


def place(conn: Connection, deal_id: int, old_stage: str, new_stage: str, index: int) -> None:
    """Puts the deal at index in new_stage's column and renumbers it, and the old column if it changed.

    An index past the end puts the deal last. The deal's stage itself is set by rules.stages.
    """
    ids = column_ids(conn, new_stage, exclude=deal_id)
    ids.insert(max(0, min(index, len(ids))), deal_id)
    renumber(conn, ids)
    if old_stage != new_stage:
        renumber(conn, column_ids(conn, old_stage, exclude=deal_id))


def put_on_top(conn: Connection, deal_id: int, old_stage: str, new_stage: str) -> None:
    """New deals, and deals whose stage changes in the edit form, go to the top of their column."""
    place(conn, deal_id, old_stage, new_stage, 0)


def close_gap(conn: Connection, stage: str) -> None:
    """Renumbers a column after a deal leaves it by being deleted."""
    renumber(conn, column_ids(conn, stage))
