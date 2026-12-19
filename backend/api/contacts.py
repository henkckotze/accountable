from fastapi import APIRouter, Response

from backend import db, records
from backend.api import DEFAULT_LIMIT, EngineDep, Limit, Offset
from backend.auth import CurrentUser
from backend.errors import NotFound
from backend.roles import ANYONE, EDITORS
from backend.rules import deletes, timelines
from backend.schemas import ContactDetail, ContactImpact, ContactIn, ContactOut, ContactPatch, TimelinePage

router = APIRouter(prefix="/contacts")


@router.get("", response_model=list[ContactOut], dependencies=[ANYONE])
def list_contacts(engine: EngineDep):
    with db.read(engine) as conn:
        return records.list_contacts(conn)


@router.post("", response_model=ContactDetail, status_code=201, dependencies=[EDITORS])
def create_contact(body: ContactIn, engine: EngineDep, user: CurrentUser):
    with db.write(engine) as conn:
        contact_id = records.create_contact(conn, body.model_dump(), user.id)
        return records.get_contact(conn, contact_id)


@router.get("/{contact_id}", response_model=ContactDetail, dependencies=[ANYONE])
def get_contact(contact_id: int, engine: EngineDep):
    with db.read(engine) as conn:
        return records.get_contact(conn, contact_id)


@router.patch("/{contact_id}", response_model=ContactDetail, dependencies=[EDITORS])
def update_contact(contact_id: int, body: ContactPatch, engine: EngineDep, user: CurrentUser):
    with db.write(engine) as conn:
        records.update_contact(conn, contact_id, body.model_dump(exclude_unset=True), user.id)
        return records.get_contact(conn, contact_id)


@router.delete("/{contact_id}", status_code=204, dependencies=[EDITORS])
def delete_contact(contact_id: int, engine: EngineDep):
    with db.write(engine) as conn:
        deletes.delete_contact(conn, contact_id)
    return Response(status_code=204)


@router.get("/{contact_id}/timeline", response_model=TimelinePage, dependencies=[ANYONE])
def contact_timeline(contact_id: int, engine: EngineDep, limit: Limit = DEFAULT_LIMIT, offset: Offset = 0):
    with db.read(engine) as conn:
        if not records.exists_contact(conn, contact_id):
            raise NotFound("Contact")
        entries, has_more = timelines.contact_timeline(conn, contact_id, limit, offset)
        return {"entries": entries, "has_more": has_more}


@router.get("/{contact_id}/delete-impact", response_model=ContactImpact, dependencies=[ANYONE])
def contact_delete_impact(contact_id: int, engine: EngineDep):
    with db.read(engine) as conn:
        impact = deletes.contact_impact(conn, contact_id)
        return {"activities": impact.activities, "blocking_deals": impact.blocking_deals}
