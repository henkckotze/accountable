from fastapi import APIRouter

from backend import clock, db
from backend.api import EngineDep
from backend.roles import ANYONE
from backend.rules.dashboard import dashboard
from backend.schemas import DashboardOut

router = APIRouter()


@router.get("/dashboard", response_model=DashboardOut, dependencies=[ANYONE])
def get_dashboard(engine: EngineDep):
    with db.read(engine) as conn:
        return dashboard(conn, clock.today())
