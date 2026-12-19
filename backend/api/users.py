"""The Users page's routes (RBAC.md, The Users page), for admins only: GET and POST /users, and PATCH and
DELETE /users/{id}. An id of pending- and a number names someone added who hasn't signed in yet."""

from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Response
from pydantic import BaseModel, BeforeValidator, Field

from backend import db, people
from backend.api import EngineDep
from backend.auth import CurrentUser
from backend.constants import ROLES, Role
from backend.roles import ADMINS
from backend.schemas import EMAIL, In, refuse, strip_text
from backend.tables import EMAIL_LENGTH

router = APIRouter(prefix="/users")


def _email(value: Any) -> str:
    text = strip_text(value) if isinstance(value, str) or value is None else None
    if text is None:
        raise refuse("Enter an email address")
    if len(text) > EMAIL_LENGTH or not EMAIL.match(text):
        raise refuse("Enter a valid email address")
    return text


def _role(value: Any) -> str:
    if not isinstance(value, str) or value not in ROLES:
        raise refuse("Choose a role")
    return value


# Checked when missing too, so a missing field gets the Users page's message.
Email = Annotated[str, BeforeValidator(_email), Field(default=None, validate_default=True)]
RoleChoice = Annotated[Role, BeforeValidator(_role), Field(default=None, validate_default=True)]


class NewUserIn(In):
    email: Email
    role: RoleChoice


class RoleIn(In):
    role: RoleChoice


class UserOut(BaseModel):
    id: str
    email: str
    name: str | None
    role: Role
    signed_in: bool
    added_at: datetime


@router.get("", response_model=list[UserOut], dependencies=[ADMINS])
def list_users(engine: EngineDep):
    with db.read(engine) as conn:
        return people.list_users(conn)


@router.post("", response_model=UserOut, status_code=201, dependencies=[ADMINS])
def add_user(body: NewUserIn, engine: EngineDep, user: CurrentUser):
    with db.write(engine) as conn:
        listed_id = people.add_user(conn, body.email, body.role, user.id)
        return people.get_user(conn, listed_id)


@router.patch("/{user_id}", response_model=UserOut, dependencies=[ADMINS])
def change_role(user_id: str, body: RoleIn, engine: EngineDep, user: CurrentUser):
    with db.write(engine) as conn:
        people.change_role(conn, user_id, body.role, user.id)
        return people.get_user(conn, user_id)


@router.delete("/{user_id}", status_code=204, dependencies=[ADMINS])
def delete_user(user_id: str, engine: EngineDep, user: CurrentUser):
    with db.write(engine) as conn:
        people.delete_user(conn, user_id, user.id)
    return Response(status_code=204)
