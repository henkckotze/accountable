from fastapi import APIRouter, Response

from backend import db, records
from backend.api import EngineDep
from backend.auth import CurrentUser
from backend.roles import EDITORS
from backend.rules import deletes
from backend.schemas import ActivityIn, ActivityOut, ActivityPatch

router = APIRouter(prefix="/activities")


@router.post("", response_model=ActivityOut, status_code=201, dependencies=[EDITORS])
def create_activity(body: ActivityIn, engine: EngineDep, user: CurrentUser):
    with db.write(engine) as conn:
        activity_id = records.create_activity(conn, body.model_dump(exclude_unset=True), user.id)
        return records.get_activity(conn, activity_id)


@router.patch("/{activity_id}", response_model=ActivityOut, dependencies=[EDITORS])
def update_activity(activity_id: int, body: ActivityPatch, engine: EngineDep, user: CurrentUser):
    with db.write(engine) as conn:
        records.update_activity(conn, activity_id, body.model_dump(exclude_unset=True), user.id)
        return records.get_activity(conn, activity_id)


@router.delete("/{activity_id}", status_code=204, dependencies=[EDITORS])
def delete_activity(activity_id: int, engine: EngineDep):
    with db.write(engine) as conn:
        deletes.delete_activity(conn, activity_id)
    return Response(status_code=204)
