from fastapi import APIRouter, Response

from backend import db, records
from backend.api import DEFAULT_LIMIT, EngineDep, Limit, Offset
from backend.errors import NotFound
from backend.rules import deletes, timelines
from backend.schemas import DealImpact, DealIn, DealOut, DealPatch, MoveIn, MoveOut, TimelinePage

router = APIRouter(prefix="/deals")


@router.get("", response_model=list[DealOut])
def list_deals(engine: EngineDep):
    with db.read(engine) as conn:
        return records.list_deals(conn)


@router.post("", response_model=DealOut, status_code=201)
def create_deal(body: DealIn, engine: EngineDep):
    with db.write(engine) as conn:
        deal_id = records.create_deal(conn, body.model_dump())
        return records.get_deal(conn, deal_id)


@router.get("/{deal_id}", response_model=DealOut)
def get_deal(deal_id: int, engine: EngineDep):
    with db.read(engine) as conn:
        return records.get_deal(conn, deal_id)


@router.patch("/{deal_id}", response_model=DealOut)
def update_deal(deal_id: int, body: DealPatch, engine: EngineDep):
    with db.write(engine) as conn:
        records.update_deal(conn, deal_id, body.model_dump(exclude_unset=True))
        return records.get_deal(conn, deal_id)


@router.delete("/{deal_id}", status_code=204)
def delete_deal(deal_id: int, engine: EngineDep):
    with db.write(engine) as conn:
        deletes.delete_deal(conn, deal_id)
    return Response(status_code=204)


@router.post("/{deal_id}/move", response_model=MoveOut)
def move_deal(deal_id: int, body: MoveIn, engine: EngineDep):
    with db.write(engine) as conn:
        return records.move_deal(conn, deal_id, body.stage, body.index)


@router.get("/{deal_id}/timeline", response_model=TimelinePage)
def deal_timeline(deal_id: int, engine: EngineDep, limit: Limit = DEFAULT_LIMIT, offset: Offset = 0):
    with db.read(engine) as conn:
        if not records.exists_deal(conn, deal_id):
            raise NotFound("Deal")
        entries, has_more = timelines.deal_timeline(conn, deal_id, limit, offset)
        return {"entries": entries, "has_more": has_more}


@router.get("/{deal_id}/delete-impact", response_model=DealImpact)
def deal_delete_impact(deal_id: int, engine: EngineDep):
    with db.read(engine) as conn:
        return {"activities": deletes.deal_impact(conn, deal_id).activities}
