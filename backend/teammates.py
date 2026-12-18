"""The sample data's four made-up teammates (sample-data.md). They have no Supabase account, so they can
sign in only through the stand-in for Supabase Auth. Jordan hasn't set a name, so the app shows their
email address."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Teammate:
    id: str
    email: str
    name: str | None


MAYA = Teammate("00000000-0000-4000-a000-000000000001", "maya@accountable.example", "Maya Ortiz")
SAM = Teammate("00000000-0000-4000-a000-000000000002", "sam@accountable.example", "Sam Patel")
PRIYA = Teammate("00000000-0000-4000-a000-000000000003", "priya@accountable.example", "Priya Nair")
JORDAN = Teammate("00000000-0000-4000-a000-000000000004", "jordan@accountable.example", None)

TEAMMATES = (MAYA, SAM, PRIYA, JORDAN)
