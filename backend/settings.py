"""The settings in architecture.md (Settings), read from the environment, with their defaults."""

import os
from dataclasses import dataclass
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = ROOT / "data" / "accountable.db"
DEFAULT_FRONTEND_DIST = ROOT / "frontend" / "dist"


@dataclass(frozen=True)
class Settings:
    db_path: Path = DEFAULT_DB_PATH
    database_url: str | None = None
    supabase_url: str | None = None
    stand_in_auth: bool = False
    render_hostname: str | None = None
    frontend_dist: Path = DEFAULT_FRONTEND_DIST
    api_port: int = 8000
    web_port: int = 5173
    test_mode: bool = False
    today: date | None = None


def refuse_unsafe(settings: Settings) -> None:
    """Stops the backend before it starts with settings that could let a test or the stand-in reach the
    team's database, or that leave nobody able to sign in."""
    if settings.database_url and settings.test_mode:
        raise SystemExit(
            "ACCOUNTABLE_TEST_MODE can't be on while DATABASE_URL is set, "
            "because the test endpoint would reset the team's database."
        )
    if settings.database_url and settings.stand_in_auth:
        raise SystemExit(
            "ACCOUNTABLE_STAND_IN_AUTH can't be on while DATABASE_URL is set, "
            "because anyone could sign in to the team's database with the stand-in's password."
        )
    if not settings.stand_in_auth and not settings.supabase_url:
        raise SystemExit(
            "SUPABASE_URL isn't set, so nobody could sign in. Add it to .env (see docs/STATUS.md), "
            "or use npm run dev:offline to sign in through the stand-in."
        )


def _text(name: str) -> str | None:
    return os.environ.get(name, "").strip() or None


def _flag(name: str) -> bool:
    return _text(name) == "1"


def _port(name: str, default: int) -> int:
    raw = _text(name)
    if raw is None:
        return default
    try:
        port = int(raw)
    except ValueError:
        raise SystemExit(f"{name} must be a port number, such as {default}. It is set to '{raw}'.")
    if not 1 <= port <= 65535:
        raise SystemExit(f"{name} must be a port number from 1 to 65535. It is set to {port}.")
    return port


def _db_path() -> Path:
    raw = _text("ACCOUNTABLE_DB_PATH")
    if raw is None:
        return DEFAULT_DB_PATH
    path = Path(raw).expanduser()
    return path if path.is_absolute() else ROOT / path


def _today() -> date | None:
    raw = _text("ACCOUNTABLE_TODAY")
    if raw is None:
        return None
    try:
        return date.fromisoformat(raw)
    except ValueError:
        raise SystemExit(f"ACCOUNTABLE_TODAY must be a date such as 2026-12-15. It is set to '{raw}'.")


def load_settings() -> Settings:
    return Settings(
        db_path=_db_path(),
        database_url=_text("DATABASE_URL"),
        supabase_url=_text("SUPABASE_URL"),
        stand_in_auth=_flag("ACCOUNTABLE_STAND_IN_AUTH"),
        render_hostname=_text("RENDER_EXTERNAL_HOSTNAME"),
        api_port=_port("ACCOUNTABLE_API_PORT", 8000),
        web_port=_port("ACCOUNTABLE_WEB_PORT", 5173),
        test_mode=_flag("ACCOUNTABLE_TEST_MODE"),
        today=_today(),
    )
