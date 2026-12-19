"""The FastAPI app. Uvicorn runs it with: uvicorn backend.main:create_app --factory"""

from fastapi import APIRouter, Depends, FastAPI

from backend import built_frontend, clock, errors, hosts, stand_in_auth
from backend.api import health, me, testing
from backend.api.routes import ROUTERS
from backend.auth import current_user, supabase_checker
from backend.db import make_engine
from backend.migrate import migrate
from backend.roles import check_routes
from backend.sample_data import reset
from backend.settings import Settings, load_settings, refuse_unsafe


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings()
    refuse_unsafe(settings)
    clock.set_today(settings.today)
    engine = make_engine(settings.database_url or settings.db_path)
    if migrate(engine):
        reset(engine, "sample")  # a new database starts with the sample data

    app = FastAPI(title="Accountable")
    app.state.settings = settings
    app.state.engine = engine
    app.state.token_checker = (
        stand_in_auth.checker() if settings.stand_in_auth else supabase_checker(settings.supabase_url or "")
    )
    app.add_middleware(clock.DeviceToday)
    app.add_middleware(hosts.HostCheck, hosts=hosts.allowed_hosts(settings.render_hostname))
    errors.install(app)

    app.include_router(health.router, prefix="/api")
    if settings.stand_in_auth:
        app.include_router(stand_in_auth.router)
    signed_in = APIRouter(prefix="/api", dependencies=[Depends(current_user)])
    signed_in.include_router(me.router)
    for router in ROUTERS:
        signed_in.include_router(router)
    if settings.test_mode:
        signed_in.include_router(testing.router)
    app.include_router(signed_in)
    check_routes(app)
    built_frontend.install(app, settings.frontend_dist)
    return app
