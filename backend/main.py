"""The FastAPI app. Uvicorn runs it with: uvicorn backend.main:create_app --factory"""

from fastapi import FastAPI
from starlette.middleware.trustedhost import TrustedHostMiddleware

from backend import clock, errors
from backend.api import activities, contacts, dashboard, deals, health, organizations, testing
from backend.db import make_engine
from backend.migrate import migrate
from backend.sample_data import reset
from backend.settings import Settings, load_settings

# The app runs on this computer only. Requests addressed to any other host name are refused, so a web
# page that points its own domain at 127.0.0.1 (DNS rebinding) can't read or change the data.
ALLOWED_HOSTS = ["127.0.0.1", "localhost"]


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings()
    clock.set_today(settings.today)
    engine = make_engine(settings.db_path)
    if migrate(engine):
        reset(engine, "sample")  # a new database starts with the sample data

    app = FastAPI(title="Accountable")
    app.state.settings = settings
    app.state.engine = engine
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=ALLOWED_HOSTS)
    errors.install(app)
    for module in (health, dashboard, organizations, contacts, deals, activities):
        app.include_router(module.router, prefix="/api")
    if settings.test_mode:
        app.include_router(testing.router, prefix="/api")
    return app
