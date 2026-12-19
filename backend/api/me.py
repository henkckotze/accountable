"""You, the person signed in (common.md, Your menu): GET /me and PATCH /me, which sets your name. It has
its own shapes, because no record has them. Every role can set their own name (RBAC.md, Roles)."""

from typing import Annotated, Any

from fastapi import APIRouter
from pydantic import BaseModel, BeforeValidator, Field

from backend import db, people
from backend.api import EngineDep
from backend.auth import CurrentUser
from backend.constants import MAX_NAME, Role
from backend.roles import ANYONE
from backend.schemas import In, limit_text, refuse, strip_text

router = APIRouter()


def _your_name(value: Any) -> str:
    text = strip_text(value) if isinstance(value, str) or value is None else None
    if text is None:
        raise refuse("Enter your name")
    return limit_text(text, MAX_NAME)


class MeIn(In):
    # Checked when missing too, so a missing name gets this form's message, not the records' one.
    name: Annotated[str, BeforeValidator(_your_name)] = Field(default=None, validate_default=True)


class MeOut(BaseModel):
    id: str
    email: str
    name: str | None
    role: Role


@router.get("/me", response_model=MeOut, dependencies=[ANYONE])
def get_me(engine: EngineDep, user: CurrentUser):
    with db.read(engine) as conn:
        return people.get(conn, user.id)


@router.patch("/me", response_model=MeOut, dependencies=[ANYONE])
def set_my_name(body: MeIn, engine: EngineDep, user: CurrentUser):
    with db.write(engine) as conn:
        people.set_name(conn, user.id, body.name)
        return people.get(conn, user.id)
