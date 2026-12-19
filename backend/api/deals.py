from fastapi import APIRouter, Response

from backend import db, records
from backend.api import DEFAULT_LIMIT, EngineDep, Limit, Offset
from backend.auth import CurrentUser
from backend.errors import NotFound
from backend.roles import ANYONE, EDITORS
from backend.rules import deletes, timelines
from backend.schemas import DealDetail, DealImpact, DealIn, DealOut, DealPatch, MoveIn, MoveOut, TimelinePage

router = APIRouter(prefix="/deals")


@router.get("", response_model=list[DealOut], dependencies=[ANYONE])
def list_deals(engine: EngineDep):
    with db.read(engine) as conn:
        return records.list_deals(conn)


@router.post("", response_model=DealDetail, status_code=201, dependencies=[EDITORS])
def create_deal(body: DealIn, engine: EngineDep, user: CurrentUser):
    with db.write(engine) as conn:
        deal_id = records.create_deal(conn, body.model_dump(), user.id)
        return records.get_deal(conn, deal_id)


@router.get("/{deal_id}", response_model=DealDetail, dependencies=[ANYONE])
def get_deal(deal_id: int, engine: EngineDep):
    with db.read(engine) as conn:
        return records.get_deal(conn, deal_id)


@router.patch("/{deal_id}", response_model=DealDetail, dependencies=[EDITORS])
def update_deal(deal_id: int, body: DealPatch, engine: EngineDep, user: CurrentUser):
    with db.write(engine) as conn:
        records.update_deal(conn, deal_id, body.model_dump(exclude_unset=True), user.id)
        return records.get_deal(conn, deal_id)


@router.delete("/{deal_id}", status_code=204, dependencies=[EDITORS])
def delete_deal(deal_id: int, engine: EngineDep):
    with db.write(engine) as conn:
        deletes.delete_deal(conn, deal_id)
    return Response(status_code=204)


@router.post("/{deal_id}/move", response_model=MoveOut, dependencies=[EDITORS])
def move_deal(deal_id: int, body: MoveIn, engine: EngineDep, user: CurrentUser):
    with db.write(engine) as conn:
        return records.move_deal(conn, deal_id, body.stage, body.index, user.id)


@router.get("/{deal_id}/timeline", response_model=TimelinePage, dependencies=[ANYONE])
def deal_timeline(deal_id: int, engine: EngineDep, limit: Limit = DEFAULT_LIMIT, offset: Offset = 0):
    with db.read(engine) as conn:
        if not records.exists_deal(conn, deal_id):
            raise NotFound("Deal")
        entries, has_more = timelines.deal_timeline(conn, deal_id, limit, offset)
        return {"entries": entries, "has_more": has_more}


@router.get("/{deal_id}/delete-impact", response_model=DealImpact, dependencies=[ANYONE])
def deal_delete_impact(deal_id: int, engine: EngineDep):
    with db.read(engine) as conn:
        return {"activities": deletes.deal_impact(conn, deal_id).activities}
