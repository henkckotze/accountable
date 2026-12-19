"""People: everyone who has signed in (sign-in.md). A person is added to users on their first request,
with the user id and email address from their token, and has no name until they set one. Each has a role
(RBAC.md), read from users on every request, so a changed role applies from the person's next request.

Admins manage people on the Users page: they add them, change their roles and delete them. Someone added
who hasn't signed in yet waits in pending_users, and the list names them with an id of pending- and a
number.
"""

from dataclasses import dataclass, replace
from datetime import datetime

from sqlalchemy import Connection, Engine, delete, false, func, insert, null, select, true, update

from backend import clock, db
from backend.constants import Role
from backend.errors import Conflict, FieldErrors, Forbidden, NotFound
from backend.tables import email_key, pending_users, search_key, users
from backend.teammates import TEAMMATES

PENDING = "pending-"
ALREADY_A_USER = "This person is already a user"
ONLY_ADMIN = "You're the only admin, so you can't change your own role."
NOT_YOURSELF = "You can't delete yourself."


@dataclass(frozen=True)
class Person:
    """The signed-in person, as their token names them."""

    id: str
    email: str


@dataclass(frozen=True)
class Member:
    """The signed-in person as users records them: their role, and whether an admin has deleted them."""

    id: str
    email: str
    role: Role
    removed: bool


def sign_in(engine: Engine, person: Person) -> Member:
    """The person as users records them, after adding them if they're new and updating their email address
    if it has changed. Most requests make one read, by primary key, and no write.

    Two first requests at once are fine: writes run one at a time, so the second finds the row.
    """
    with db.read(engine) as conn:
        member = _member(conn, person.id)
    if member is not None and member.email == person.email:
        return member
    with db.write(engine) as conn:
        return _record(conn, person)


def _member(conn: Connection, user_id: str) -> Member | None:
    row = conn.execute(select(users.c.email, users.c.role, users.c.removed_at).where(users.c.id == user_id)).first()
    if row is None:
        return None
    return Member(id=user_id, email=row.email, role=Role(row.role), removed=row.removed_at is not None)


def _record(conn: Connection, person: Person) -> Member:
    """Adds the person or updates their email address, in the caller's write transaction."""
    member = _member(conn, person.id)
    now = clock.now()
    if member is None:
        return _add(conn, person, now)
    if member.email != person.email:
        conn.execute(update(users).where(users.c.id == person.id).values(email=person.email, updated_at=now))
    return replace(member, email=person.email)


def _add(conn: Connection, person: Person, now: datetime) -> Member:
    """A first sign-in. The person takes the role an admin chose for their email address on the Users page,
    and that entry goes, its date kept as the date they were added. With no entry, they're Read only."""
    pending = conn.execute(
        select(pending_users.c.id, pending_users.c.role, pending_users.c.created_at).where(
            pending_users.c.email_key == email_key(person.email)
        )
    ).first()
    role = Role(pending.role) if pending else Role.READ_ONLY
    added_at = pending.created_at if pending else now
    conn.execute(insert(users).values(id=person.id, email=person.email, role=role, created_at=added_at, updated_at=now))
    if pending:
        conn.execute(delete(pending_users).where(pending_users.c.id == pending.id))
    return Member(id=person.id, email=person.email, role=role, removed=False)


def get(conn: Connection, user_id: str) -> dict:
    row = conn.execute(
        select(users.c.id, users.c.email, users.c.name, users.c.role).where(users.c.id == user_id)
    ).first()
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
    """Puts the made-up teammates back as the sample data has them, with their fixed roles and access,
    keeping everyone else in users."""
    now = clock.now()
    for teammate in TEAMMATES:
        wanted = {"email": teammate.email, "name": teammate.name, "role": teammate.role, "removed_at": None}
        row = conn.execute(
            select(users.c.email, users.c.name, users.c.role, users.c.removed_at).where(users.c.id == teammate.id)
        ).first()
        if row is None:
            conn.execute(insert(users).values(id=teammate.id, **wanted, created_at=now, updated_at=now))
        elif dict(row._mapping) != wanted:
            conn.execute(update(users).where(users.c.id == teammate.id).values(**wanted, updated_at=now))


# ---------- The Users page ----------


def list_users(conn: Connection) -> list[dict]:
    """Everyone who can use Accountable and everyone added who hasn't signed in yet, A to Z by name, or by
    email address for people with no name. Deleted people aren't listed."""
    signed_in = conn.execute(
        select(
            users.c.id,
            users.c.email,
            users.c.name,
            users.c.role,
            users.c.created_at.label("added_at"),
            true().label("signed_in"),
        ).where(users.c.removed_at.is_(None))
    )
    waiting = conn.execute(
        select(
            pending_users.c.id,
            pending_users.c.email,
            null().label("name"),
            pending_users.c.role,
            pending_users.c.created_at.label("added_at"),
            false().label("signed_in"),
        )
    )
    listed = [
        *(dict(row._mapping) for row in signed_in),
        *({**row._mapping, "id": f"{PENDING}{row.id}"} for row in waiting),
    ]
    return sorted(listed, key=lambda user: search_key(user["name"] or user["email"]))


def get_user(conn: Connection, listed_id: str) -> dict:
    found = next((user for user in list_users(conn) if user["id"] == listed_id), None)
    if found is None:
        raise NotFound("User")
    return found


def add_user(conn: Connection, email: str, role: Role, added_by: str) -> str:
    """Adds a person by email address, with the role they'll get the first time they sign in, and returns
    their id in the list. A deleted person's address gives them access back, with this role, at once."""
    key = email_key(email)
    known = [
        row
        for row in conn.execute(select(users.c.id, users.c.email, users.c.removed_at, users.c.created_at))
        if email_key(row.email) == key
    ]
    waiting = conn.execute(select(pending_users.c.id).where(pending_users.c.email_key == key)).first()
    if waiting is not None or any(row.removed_at is None for row in known):
        raise FieldErrors({"email": ALREADY_A_USER})
    now = clock.now()
    if known:
        # The newest row is the account that signs in, should the person's Supabase account have been made again.
        person = max(known, key=lambda row: row.created_at)
        conn.execute(update(users).where(users.c.id == person.id).values(role=role, removed_at=None, updated_at=now))
        return person.id
    pending_id = db.insert_row(
        conn, pending_users, email=email, email_key=key, role=role, created_by=added_by, created_at=now
    )
    return f"{PENDING}{pending_id}"


def change_role(conn: Connection, listed_id: str, role: Role, admin_id: str) -> None:
    """Changes a person's role, or the role waiting for someone who hasn't signed in yet. An admin can't
    change their own role while they're the only admin (RBAC.md, Keeping an admin)."""
    _check_still_admin(conn, admin_id)
    pending_id = _pending_id(listed_id)
    if pending_id is not None:
        changed = conn.execute(update(pending_users).where(pending_users.c.id == pending_id).values(role=role))
    else:
        if listed_id == admin_id and role != Role.ADMIN and _admin_count(conn) == 1:
            raise Conflict(ONLY_ADMIN)
        changed = conn.execute(
            update(users)
            .where(users.c.id == listed_id, users.c.removed_at.is_(None))
            .values(role=role, updated_at=clock.now())
        )
    if changed.rowcount == 0:
        raise NotFound("User")


def delete_user(conn: Connection, listed_id: str, admin_id: str) -> None:
    """Takes a person's access away, keeping their row in users so their name stays on their records, or
    takes someone who hasn't signed in yet off the list. An admin can't delete themselves."""
    _check_still_admin(conn, admin_id)
    pending_id = _pending_id(listed_id)
    if pending_id is not None:
        deleted = conn.execute(delete(pending_users).where(pending_users.c.id == pending_id))
    else:
        if listed_id == admin_id:
            raise Conflict(NOT_YOURSELF)
        deleted = conn.execute(
            update(users)
            .where(users.c.id == listed_id, users.c.removed_at.is_(None))
            .values(removed_at=clock.now(), updated_at=clock.now())
        )
    if deleted.rowcount == 0:
        raise NotFound("User")


def _check_still_admin(conn: Connection, admin_id: str) -> None:
    """The person making the change is still an admin, read again inside the write. Writes run one at a
    time, so if two admins demote each other at the same moment, the second finds they no longer are one,
    and Accountable keeps an admin."""
    member = _member(conn, admin_id)
    if member is None or member.removed:
        raise Forbidden("removed")
    if member.role != Role.ADMIN:
        raise Forbidden("role")


def _admin_count(conn: Connection) -> int:
    return conn.execute(
        select(func.count()).select_from(users).where(users.c.role == Role.ADMIN, users.c.removed_at.is_(None))
    ).scalar_one()


def _pending_id(listed_id: str) -> int | None:
    """The pending_users id in an id such as pending-3, or None for a person who has signed in."""
    if not listed_id.startswith(PENDING):
        return None
    number = listed_id.removeprefix(PENDING)
    if not number.isdecimal():
        raise NotFound("User")
    return int(number)
