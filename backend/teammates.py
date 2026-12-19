"""The sample data's four made-up teammates (sample-data.md). They have no Supabase account, so they can
sign in only through the stand-in for Supabase Auth. Jordan hasn't set a name, so the app shows their
email address. Each has a fixed role, so the tests can sign in as each role (RBAC.md)."""

from dataclasses import dataclass

from backend.constants import Role


@dataclass(frozen=True)
class Teammate:
    id: str
    email: str
    name: str | None
    role: Role


MAYA = Teammate("00000000-0000-4000-a000-000000000001", "maya@accountable.example", "Maya Ortiz", Role.ADMIN)
SAM = Teammate("00000000-0000-4000-a000-000000000002", "sam@accountable.example", "Sam Patel", Role.READ_WRITE)
PRIYA = Teammate("00000000-0000-4000-a000-000000000003", "priya@accountable.example", "Priya Nair", Role.READ_ONLY)
JORDAN = Teammate("00000000-0000-4000-a000-000000000004", "jordan@accountable.example", None, Role.READ_ONLY)

TEAMMATES = (MAYA, SAM, PRIYA, JORDAN)
