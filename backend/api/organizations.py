from fastapi import APIRouter, Response

from backend import db, records
from backend.api import DEFAULT_LIMIT, EngineDep, Limit, Offset
from backend.auth import CurrentUser
from backend.errors import NotFound
from backend.roles import ANYONE, EDITORS
from backend.rules import deletes, timelines
from backend.schemas import (
    OrganizationDetail,
    OrganizationImpact,
    OrganizationIn,
    OrganizationListItem,
    OrganizationPatch,
    TimelinePage,
)

router = APIRouter(prefix="/organizations")


@router.get("", response_model=list[OrganizationListItem], dependencies=[ANYONE])
def list_organizations(engine: EngineDep):
    with db.read(engine) as conn:
        return records.list_organizations(conn)


@router.post("", response_model=OrganizationDetail, status_code=201, dependencies=[EDITORS])
def create_organization(body: OrganizationIn, engine: EngineDep, user: CurrentUser):
    with db.write(engine) as conn:
        organization_id = records.create_organization(conn, body.model_dump(), user.id)
        return records.get_organization(conn, organization_id)


@router.get("/{organization_id}", response_model=OrganizationDetail, dependencies=[ANYONE])
def get_organization(organization_id: int, engine: EngineDep):
    with db.read(engine) as conn:
        return records.get_organization(conn, organization_id)


@router.patch("/{organization_id}", response_model=OrganizationDetail, dependencies=[EDITORS])
def update_organization(organization_id: int, body: OrganizationPatch, engine: EngineDep, user: CurrentUser):
    with db.write(engine) as conn:
        records.update_organization(conn, organization_id, body.model_dump(exclude_unset=True), user.id)
        return records.get_organization(conn, organization_id)


@router.delete("/{organization_id}", status_code=204, dependencies=[EDITORS])
def delete_organization(organization_id: int, engine: EngineDep):
    with db.write(engine) as conn:
        deletes.delete_organization(conn, organization_id)
    return Response(status_code=204)


@router.get("/{organization_id}/timeline", response_model=TimelinePage, dependencies=[ANYONE])
def organization_timeline(organization_id: int, engine: EngineDep, limit: Limit = DEFAULT_LIMIT, offset: Offset = 0):
    with db.read(engine) as conn:
        if not records.exists_organization(conn, organization_id):
            raise NotFound("Organization")
        entries, has_more = timelines.organization_timeline(conn, organization_id, limit, offset)
        return {"entries": entries, "has_more": has_more}


@router.get("/{organization_id}/delete-impact", response_model=OrganizationImpact, dependencies=[ANYONE])
def organization_delete_impact(organization_id: int, engine: EngineDep):
    with db.read(engine) as conn:
        impact = deletes.organization_impact(conn, organization_id)
        return {"contacts": impact.contacts, "deals": impact.deals}
