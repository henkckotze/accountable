"""People: everyone who has signed in (sign-in.md). A person is added to users on their first request,
with the user id and email address from their token, and has no name until they set one."""

from dataclasses import dataclass

from sqlalchemy import Connection, Engine, insert, select, update

from backend import clock, db
from backend.errors import NotFound
from backend.tables import users
from backend.teammates import TEAMMATES


@dataclass(frozen=True)
class Person:
    """The signed-in person, as their token names them."""

    id: str
    email: str


def record(engine: Engine, person: Person, recorded: set[Person]) -> None:
    """Adds the person to users if they're new, and updates their email address if it has changed.

    `recorded` is a note in memory of the people already recorded with that address, so most requests
    don't write. Two first requests at once are fine: writes run one at a time, so the second finds the row.
    """
    if person in recorded:
        return
    with db.write(engine) as conn:
        _save(conn, person.id, person.email)
    recorded.add(person)


def _save(conn: Connection, user_id: str, email: str, **name: str | None) -> None:
    """Inserts or updates one row of users. A name is changed only when one is passed."""
    row = conn.execute(select(users.c.email, users.c.name).where(users.c.id == user_id)).first()
    now = clock.now()
    if row is None:
        conn.execute(insert(users).values(id=user_id, email=email, created_at=now, updated_at=now, **name))
    elif row.email != email or ("name" in name and row.name != name["name"]):
        conn.execute(update(users).where(users.c.id == user_id).values(email=email, updated_at=now, **name))


def get(conn: Connection, user_id: str) -> dict:
    row = conn.execute(select(users.c.id, users.c.email, users.c.name).where(users.c.id == user_id)).first()
    if row is None:
        raise NotFound("Person")
    return dict(row._mapping)


def find(conn: Connection, user_ids) -> dict[str, dict]:
    """The people with these user ids, each as {"id", "email", "name"}, by user id."""
    wanted = {user_id for user_id in user_ids if user_id is not None}
    if not wanted:
        return {}
    rows = conn.execute(select(users.c.id, users.c.email, users.c.name).where(users.c.id.in_(wanted)))
    return {row.id: dict(row._mapping) for row in rows}


def set_name(conn: Connection, user_id: str, name: str) -> None:
    if conn.execute(update(users).where(users.c.id == user_id).values(name=name, updated_at=clock.now())).rowcount == 0:
        raise NotFound("Person")


def put_back_teammates(conn: Connection) -> None:
    """Puts the made-up teammates back as the sample data has them, keeping everyone else in users."""
    for teammate in TEAMMATES:
        _save(conn, teammate.id, teammate.email, name=teammate.name)
