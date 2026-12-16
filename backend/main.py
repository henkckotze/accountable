"""The FastAPI app. Uvicorn runs it with: uvicorn backend.main:create_app --factory"""

from fastapi import FastAPI

from backend import clock, errors
from backend.api import activities, contacts, dashboard, deals, health, organizations, testing
from backend.db import make_engine
from backend.migrate import migrate
from backend.sample_data import reset
from backend.settings import Settings, load_settings


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings()
    clock.set_today(settings.today)
    engine = make_engine(settings.db_path)
    if migrate(engine):
        reset(engine, "sample")  # a new database starts with the sample data

    app = FastAPI(title="Accountable")
    app.state.settings = settings
    app.state.engine = engine
    errors.install(app)
    for module in (health, dashboard, organizations, contacts, deals, activities):
        app.include_router(module.router, prefix="/api")
    if settings.test_mode:
        app.include_router(testing.router, prefix="/api")
    return app
