"""POST /api/test/reset, added only in test mode (ACCOUNTABLE_TEST_MODE=1)."""

from fastapi import APIRouter

from backend.api import EngineDep
from backend.roles import ADMINS
from backend.sample_data import reset as reset_data
from backend.schemas import ResetIn

router = APIRouter()


@router.post("/test/reset", dependencies=[ADMINS])
def reset(body: ResetIn, engine: EngineDep) -> dict[str, str]:
    reset_data(engine, body.dataset)
    return {"status": "ok", "dataset": body.dataset}
