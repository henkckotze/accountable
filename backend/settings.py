"""The five settings in spec 7, read from the environment, with their defaults."""

import os
from dataclasses import dataclass
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = ROOT / "data" / "accountable.db"


@dataclass(frozen=True)
class Settings:
    db_path: Path = DEFAULT_DB_PATH
    api_port: int = 8000
    web_port: int = 5173
    test_mode: bool = False
    today: date | None = None


def _port(name: str, default: int) -> int:
    raw = os.environ.get(name, "").strip()
    if not raw:
        return default
    try:
        port = int(raw)
    except ValueError:
        raise SystemExit(f"{name} must be a port number, such as {default}. It is set to '{raw}'.")
    if not 1 <= port <= 65535:
        raise SystemExit(f"{name} must be a port number from 1 to 65535. It is set to {port}.")
    return port


def _db_path() -> Path:
    raw = os.environ.get("ACCOUNTABLE_DB_PATH", "").strip()
    if not raw:
        return DEFAULT_DB_PATH
    path = Path(raw).expanduser()
    return path if path.is_absolute() else ROOT / path


def _today() -> date | None:
    raw = os.environ.get("ACCOUNTABLE_TODAY", "").strip()
    if not raw:
        return None
    try:
        return date.fromisoformat(raw)
    except ValueError:
        raise SystemExit(f"ACCOUNTABLE_TODAY must be a date such as 2026-12-15. It is set to '{raw}'.")


def load_settings() -> Settings:
    return Settings(
        db_path=_db_path(),
        api_port=_port("ACCOUNTABLE_API_PORT", 8000),
        web_port=_port("ACCOUNTABLE_WEB_PORT", 5173),
        test_mode=os.environ.get("ACCOUNTABLE_TEST_MODE", "").strip() == "1",
        today=_today(),
    )
