"""npm run seed: puts back the sample data, after saying what will be lost and getting a typed yes.

It works only on the local database (ACCOUNTABLE_DB_PATH), never on DATABASE_URL, even when that's set,
so it can't touch the team's database on Supabase. Everyone who has signed in is kept, with their names.
"""

import sys

from backend import clock, db, records
from backend.db import make_engine
from backend.migrate import migrate
from backend.sample_data import reset
from backend.settings import load_settings


def _plural(n: int, one: str, many: str) -> str:
    return f"{n:,} {one if n == 1 else many}"


def main() -> int:
    settings = load_settings()
    clock.set_today(settings.today)
    existed = settings.db_path.exists()
    engine = make_engine(settings.db_path)
    try:
        was_new = migrate(engine)
        if not existed or was_new:
            reset(engine, "sample")
            print(f"Created a new database with the sample data at {settings.db_path}")
            return 0

        with db.read(engine) as conn:
            n = records.counts(conn)
        print(
            f"This deletes your {_plural(n['organizations'], 'organization', 'organizations')}, "
            f"{_plural(n['contacts'], 'contact', 'contacts')}, {_plural(n['deals'], 'deal', 'deals')} "
            f"and {_plural(n['activities'], 'activity', 'activities')}, and puts back the sample data."
        )
        try:
            answer = input("Type yes to continue: ")
        except EOFError:
            answer = ""
            print()
        if "".join(answer.split()).lower() != "yes":
            print("Nothing changed.")
            return 0
        reset(engine, "sample")
        print("Done. The sample data is back. If Accountable is open in your browser, refresh the page.")
        return 0
    finally:
        engine.dispose()


if __name__ == "__main__":
    sys.exit(main())
