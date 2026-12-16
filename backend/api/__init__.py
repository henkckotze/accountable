"""The routes in spec 7 API. Each checks its input, calls the rules in one transaction and returns the result."""

from typing import Annotated

from fastapi import Depends, Query, Request
from sqlalchemy import Engine

from backend.constants import TIMELINE_PAGE


def _engine(request: Request) -> Engine:
    return request.app.state.engine


EngineDep = Annotated[Engine, Depends(_engine)]
Limit = Annotated[int, Query(ge=1, le=200)]
Offset = Annotated[int, Query(ge=0)]
DEFAULT_LIMIT = TIMELINE_PAGE
