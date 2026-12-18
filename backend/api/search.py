from fastapi import APIRouter

from backend import db
from backend.api import EngineDep
from backend.rules.search import search
from backend.schemas import SearchOut

router = APIRouter()


@router.get("/search", response_model=SearchOut)
def get_search(engine: EngineDep, q: str = ""):
    with db.read(engine) as conn:
        return search(conn, q)
