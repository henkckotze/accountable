"""The fixed lists: stages, contact statuses, activity types, event kinds (spec 2 and 3) and roles (RBAC.md)."""

from enum import StrEnum

STAGES = ("new", "qualified", "proposal", "negotiation", "won", "lost")
OPEN_STAGES = ("new", "qualified", "proposal", "negotiation")
CLOSED_STAGES = ("won", "lost")
STAGE_NAMES = {
    "new": "New",
    "qualified": "Qualified",
    "proposal": "Proposal",
    "negotiation": "Negotiation",
    "won": "Won",
    "lost": "Lost",
}
USUAL_PROBABILITY = {"new": 10, "qualified": 25, "proposal": 50, "negotiation": 75, "won": 100, "lost": 0}
# The funnel's stages, in order (concern 8).
FUNNEL_STAGES = ("new", "qualified", "proposal", "negotiation", "won")

CONTACT_STATUSES = ("lead", "qualified", "customer")
ACTIVITY_TYPES = ("note", "call", "email")
EVENT_KINDS = ("stage_changed", "became_customer")


class Role(StrEnum):
    """The three roles (RBAC.md, Roles). They're kept in users as these values."""

    ADMIN = "admin"
    READ_WRITE = "read_write"
    READ_ONLY = "read_only"


ROLES = tuple(role.value for role in Role)

MAX_NAME = 200
MAX_TEXT = 5000
MAX_VALUE = 999_999_999
TIMELINE_PAGE = 50
