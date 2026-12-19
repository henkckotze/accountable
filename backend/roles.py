"""The role each route needs (RBAC.md, On the server).

Every route under /api, apart from the health check, declares one of ANYONE, EDITORS or ADMINS in its
dependencies. Each runs after the token check, so a request without a valid token still gets 401 first.
check_routes refuses to start an app with a route that declares none, so a new route can't be left open.
"""

from collections.abc import Callable

from fastapi import Depends, FastAPI
from fastapi.dependencies.models import Dependant
from fastapi.routing import iter_route_contexts

from backend.auth import CurrentUser
from backend.constants import Role
from backend.errors import Forbidden

OPEN_ROUTES = {"/api/health"}


def _allowing(*roles: Role) -> Callable[[CurrentUser], None]:
    def needs_role(user: CurrentUser) -> None:
        if user.role not in roles:
            raise Forbidden("role")

    return needs_role


_anyone = _allowing(*Role)
_editors = _allowing(Role.ADMIN, Role.READ_WRITE)
_admins = _allowing(Role.ADMIN)
_ROLE_CHECKS = {_anyone, _editors, _admins}

ANYONE = Depends(_anyone)
"""Every role: routes that only read, and setting your own name."""
EDITORS = Depends(_editors)
"""Admin and Read and write: routes that add, edit, delete or move a record, or mark a follow-up done."""
ADMINS = Depends(_admins)
"""Admin only: the /users routes and the test reset."""


def _declares_role(dependant: Dependant) -> bool:
    return any(sub.call in _ROLE_CHECKS or _declares_role(sub) for sub in dependant.dependencies)


def _is_api(path: str) -> bool:
    return (path == "/api" or path.startswith("/api/")) and path not in OPEN_ROUTES


def check_routes(app: FastAPI) -> None:
    """Refuses to start the app if any /api route other than the health check declares no role. FastAPI keeps
    included routers nested, so the routes are walked as FastAPI's OpenAPI schema walks them, with the
    dependencies each one gets from the routers it's included in."""
    undeclared = []
    for route in iter_route_contexts(app.routes):
        dependant: Dependant | None = getattr(route, "dependant", None)
        if _is_api(route.path or "") and (dependant is None or not _declares_role(dependant)):
            undeclared.append(f"{', '.join(sorted(route.methods or ()))} {route.path}")
    if undeclared:
        raise RuntimeError(f"These routes declare no role (ANYONE, EDITORS or ADMINS): {'; '.join(undeclared)}")
