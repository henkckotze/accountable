"""The shapes of requests and responses, with the field rules of spec 2 and the forms' messages (spec 5.8).

Each field's rule is a "before" validator that cleans the value and refuses it with the message the
form shows. Edits are read with exclude_unset, so only the fields sent are changed.
"""

import re
from datetime import UTC, date, datetime, timedelta
from typing import Annotated, Any, Literal, LiteralString

from pydantic import BaseModel, BeforeValidator, ConfigDict
from pydantic_core import PydanticCustomError

from backend import clock
from backend.constants import ACTIVITY_TYPES, CONTACT_STATUSES, MAX_NAME, MAX_TEXT, MAX_VALUE, STAGES

# A minute's allowance for the browser's clock being a little ahead of the server's.
FUTURE_ALLOWANCE = timedelta(minutes=1)
EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def refuse(message: LiteralString, context: dict[str, str] | None = None) -> PydanticCustomError:
    """A field's error, with the message the form shows. Pydantic fills in {key} in it from context."""
    return PydanticCustomError("accountable", message, context)


def strip_text(value: Any) -> str | None:
    """Strips text; blank text counts as no value."""
    if value is None:
        return None
    if not isinstance(value, str):
        raise refuse("Enter text")
    value = value.strip()
    return value or None


def limit_text(value: str, limit: int) -> str:
    if len(value) > limit:
        raise refuse("Use {limit} characters or fewer", {"limit": f"{limit:,}"})
    return value


def _optional_text(value: Any, limit: int) -> str | None:
    text = strip_text(value)
    return None if text is None else limit_text(text, limit)


def _name(value: Any) -> str:
    text = strip_text(value) if isinstance(value, str) or value is None else None
    if text is None:
        raise refuse("Enter a name")
    return limit_text(text, MAX_NAME)


def _short_text(value: Any) -> str | None:
    return _optional_text(value, MAX_NAME)


def _notes(value: Any) -> str | None:
    return _optional_text(value, MAX_TEXT)


def _email(value: Any) -> str | None:
    text = strip_text(value)
    if text is not None and (len(text) > 320 or not EMAIL.match(text)):
        raise refuse("Enter a valid email address")
    return text


def _website(value: Any) -> str | None:
    """Adds https:// when the user leaves it out."""
    text = strip_text(value)
    if text is None:
        return None
    if not re.match(r"^https?://", text, re.IGNORECASE):
        text = f"https://{text}"
    return limit_text(text, 2000)


def _choice(options: tuple[str, ...], message: LiteralString):
    def check(value: Any) -> str:
        if not isinstance(value, str) or value not in options:
            raise refuse(message)
        return value

    return check


def _whole_number(value: Any) -> int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    if isinstance(value, float) and value.is_integer():
        return int(value)
    if isinstance(value, str) and re.fullmatch(r"\s*-?\d+\s*", value):
        return int(value)
    return None


def _value(value: Any) -> int:
    number = _whole_number(value)
    if number is None:
        if isinstance(value, (int, float)) and not isinstance(value, bool) and value >= 0:
            raise refuse("Enter a value in whole dollars")
        raise refuse("Enter a value of $0 or more")
    if number < 0:
        raise refuse("Enter a value of $0 or more")
    if number > MAX_VALUE:
        raise refuse("Enter a value of $999,999,999 or less")
    return number


def _probability(value: Any) -> int:
    number = _whole_number(value)
    if number is None or not 0 <= number <= 100:
        raise refuse("Enter a probability from 0% to 100%")
    return number


def _optional_probability(value: Any) -> int | None:
    return None if value is None else _probability(value)


def _record_id(message: LiteralString):
    def check(value: Any) -> int:
        number = _whole_number(value)
        if number is None or number < 1:
            raise refuse(message)
        return number

    return check


def _optional_record_id(message: LiteralString):
    check = _record_id(message)
    return lambda value: None if value is None or value == "" else check(value)


def _date(message: LiteralString, optional: bool):
    def check(value: Any) -> date | None:
        if value is None or value == "":
            if optional:
                return None
            raise refuse(message)
        if isinstance(value, date) and not isinstance(value, datetime):
            return value
        if isinstance(value, str):
            try:
                return date.fromisoformat(value.strip())
            except ValueError:
                pass
        raise refuse(message)

    return check


def _when(value: Any) -> datetime:
    """A time, which can't be later than now. A time without a zone is taken to be UTC."""
    if value is None or value == "":
        raise refuse("Enter when it happened")
    if isinstance(value, str):
        try:
            value = datetime.fromisoformat(value.strip())
        except ValueError:
            raise refuse("Enter when it happened")
    if not isinstance(value, datetime):
        raise refuse("Enter when it happened")
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    if value > clock.now() + FUTURE_ALLOWANCE:
        raise refuse("The time can't be in the future")
    return value.astimezone(UTC)


def _index(value: Any) -> int:
    number = _whole_number(value)
    if number is None or number < 0:
        raise refuse("Choose a place in the column")
    return number


def _description(value: Any) -> str:
    text = strip_text(value) if isinstance(value, str) or value is None else None
    if text is None:
        raise refuse("Enter a description")
    return limit_text(text, MAX_TEXT)


def _done(value: Any) -> bool:
    if not isinstance(value, bool):
        raise refuse("Choose done or not done")
    return value


_status = _choice(CONTACT_STATUSES, "Choose a status")
_stage = _choice(STAGES, "Choose a stage")
_activity_type = _choice(ACTIVITY_TYPES, "Choose a type")
_main_contact_id = _record_id("Choose a main contact")
_close_date = _date("Choose a close date", optional=False)

Name = Annotated[str, BeforeValidator(_name)]
ShortText = Annotated[str | None, BeforeValidator(_short_text)]
Notes = Annotated[str | None, BeforeValidator(_notes)]
Email = Annotated[str | None, BeforeValidator(_email)]
Website = Annotated[str | None, BeforeValidator(_website)]
Status = Annotated[str, BeforeValidator(_status)]
Stage = Annotated[str, BeforeValidator(_stage)]
ActivityType = Annotated[str, BeforeValidator(_activity_type)]
Value = Annotated[int, BeforeValidator(_value)]
Probability = Annotated[int, BeforeValidator(_probability)]
OptionalProbability = Annotated[int | None, BeforeValidator(_optional_probability)]
MainContactId = Annotated[int, BeforeValidator(_main_contact_id)]
OrganizationId = Annotated[int | None, BeforeValidator(_optional_record_id("Choose an organization"))]
ContactId = Annotated[int | None, BeforeValidator(_optional_record_id("Choose a contact or a deal"))]
DealId = Annotated[int | None, BeforeValidator(_optional_record_id("Choose a contact or a deal"))]
CloseDate = Annotated[date, BeforeValidator(_close_date)]
OptionalCloseDate = Annotated[date | None, BeforeValidator(_date("Choose a close date", optional=True))]
FollowUpDate = Annotated[date | None, BeforeValidator(_date("Choose a follow-up date", optional=True))]
When = Annotated[datetime, BeforeValidator(_when)]
Description = Annotated[str, BeforeValidator(_description)]
Done = Annotated[bool, BeforeValidator(_done)]
Index = Annotated[int, BeforeValidator(_index)]

# The same rules for a field that can be left out, which then stays None. One sent as null still meets its
# rule, so an edit can't empty a field that needs a value.
NameIfSent = Annotated[str | None, BeforeValidator(_name)]
StatusIfSent = Annotated[str | None, BeforeValidator(_status)]
StageIfSent = Annotated[str | None, BeforeValidator(_stage)]
ActivityTypeIfSent = Annotated[str | None, BeforeValidator(_activity_type)]
ValueIfSent = Annotated[int | None, BeforeValidator(_value)]
ProbabilityIfSent = Annotated[int | None, BeforeValidator(_probability)]
MainContactIdIfSent = Annotated[int | None, BeforeValidator(_main_contact_id)]
CloseDateIfSent = Annotated[date | None, BeforeValidator(_close_date)]
WhenIfSent = Annotated[datetime | None, BeforeValidator(_when)]
DescriptionIfSent = Annotated[str | None, BeforeValidator(_description)]
DoneIfSent = Annotated[bool | None, BeforeValidator(_done)]


class In(BaseModel):
    model_config = ConfigDict(extra="ignore")


# ---------- Requests ----------


class OrganizationIn(In):
    name: Name
    website: Website = None
    industry: ShortText = None
    notes: Notes = None


class OrganizationPatch(In):
    name: NameIfSent = None
    website: Website = None
    industry: ShortText = None
    notes: Notes = None


class ContactIn(In):
    name: Name
    email: Email = None
    phone: ShortText = None
    job_title: ShortText = None
    organization_id: OrganizationId = None
    status: Status = "lead"


class ContactPatch(In):
    name: NameIfSent = None
    email: Email = None
    phone: ShortText = None
    job_title: ShortText = None
    organization_id: OrganizationId = None
    status: StatusIfSent = None


class DealIn(In):
    name: Name
    main_contact_id: MainContactId
    organization_id: OrganizationId = None
    stage: Stage = "new"
    value: Value
    probability: OptionalProbability = None  # the stage's usual probability when left out
    close_date: OptionalCloseDate = None  # 30 days ahead, or today for Won and Lost, when left out


class DealPatch(In):
    name: NameIfSent = None
    main_contact_id: MainContactIdIfSent = None
    organization_id: OrganizationId = None
    stage: StageIfSent = None
    value: ValueIfSent = None
    probability: ProbabilityIfSent = None
    close_date: CloseDateIfSent = None


class MoveIn(In):
    stage: Stage
    index: Index  # the deal's place in its new column, counted from 0


class ActivityIn(In):
    type: ActivityType = "note"
    contact_id: ContactId = None
    deal_id: DealId = None
    description: Description
    occurred_at: WhenIfSent = None  # now, when left out
    follow_up_date: FollowUpDate = None
    follow_up_done: Done = False


class ActivityPatch(In):
    type: ActivityTypeIfSent = None
    contact_id: ContactId = None
    deal_id: DealId = None
    description: DescriptionIfSent = None
    occurred_at: WhenIfSent = None
    follow_up_date: FollowUpDate = None
    follow_up_done: DoneIfSent = None


class ResetIn(In):
    dataset: Literal["sample", "large"] = "sample"


# ---------- Responses ----------


class Ref(BaseModel):
    id: int
    name: str


class PersonOut(BaseModel):
    """Someone who signed in. Their name is null until they set one, and the app shows their email."""

    id: str
    email: str
    name: str | None


class WhoAdded(BaseModel):
    """Who added a single record and who last changed it: null on records from before sign-in came."""

    created_by: PersonOut | None
    updated_by: PersonOut | None


class OrganizationOut(BaseModel):
    id: int
    name: str
    website: str | None
    industry: str | None
    notes: str | None
    created_at: datetime
    updated_at: datetime


class OrganizationListItem(OrganizationOut):
    contact_count: int
    open_deal_count: int
    open_value: int


class ContactOut(BaseModel):
    id: int
    name: str
    email: str | None
    phone: str | None
    job_title: str | None
    organization_id: int | None
    organization: Ref | None
    status: str
    created_at: datetime
    updated_at: datetime


class DealOut(BaseModel):
    id: int
    name: str
    organization_id: int | None
    organization: Ref | None
    main_contact_id: int
    main_contact: Ref
    stage: str
    value: int
    probability: int
    close_date: date
    position: int
    created_at: datetime
    updated_at: datetime


class DealDetail(DealOut, WhoAdded):
    pass


class OrganizationDetail(OrganizationOut, WhoAdded):
    contacts: list[ContactOut]
    deals: list[DealOut]
    open_value: int
    expected_revenue: float
    revenue_won: int


class ContactDetail(ContactOut, WhoAdded):
    deals: list[DealOut]


class ActivityOut(BaseModel):
    id: int
    type: str
    contact_id: int | None
    deal_id: int | None
    description: str
    occurred_at: datetime
    follow_up_date: date | None
    follow_up_done: bool
    created_at: datetime
    updated_at: datetime


class TimelineActivity(BaseModel):
    id: int
    type: str
    description: str
    occurred_at: datetime
    follow_up_date: date | None
    follow_up_done: bool
    contact_id: int | None
    deal_id: int | None
    created_by: PersonOut | None


class TimelineEntry(BaseModel):
    key: str
    kind: Literal["activity", "stage_changed", "became_customer"]
    id: int
    occurred_at: datetime
    deal: Ref | None
    contact: Ref | None
    activity: TimelineActivity | None
    from_stage: str | None
    to_stage: str | None
    deal_name: str | None


class TimelinePage(BaseModel):
    entries: list[TimelineEntry]
    has_more: bool


class OrganizationImpact(BaseModel):
    contacts: int
    deals: int


class ContactImpact(BaseModel):
    activities: int
    blocking_deals: list[Ref]


class DealImpact(BaseModel):
    activities: int


class MoveOut(BaseModel):
    deal: DealOut
    from_stage: str
    contact_became_customer: bool


class FollowUp(BaseModel):
    id: int
    type: str
    description: str
    follow_up_date: date
    deal: Ref | None
    contact: Ref | None


class FollowUps(BaseModel):
    overdue: list[FollowUp]
    due_soon: list[FollowUp]


class MonthFigures(BaseModel):
    month: str
    revenue_won: int
    won: int
    lost: int


class StageFigures(BaseModel):
    stage: str
    count: int
    value: int
    expected: float


class Totals(BaseModel):
    count: int
    value: int
    expected: float


class FunnelStage(BaseModel):
    stage: str
    value: int


class DashboardOut(BaseModel):
    today: date
    months: list[MonthFigures]
    revenue_won: int
    won_count: int
    lost_count: int
    open_by_stage: list[StageFigures]
    open_totals: Totals
    funnel: list[FunnelStage]
    follow_ups: FollowUps
    recent_activity: list[TimelineEntry]


# ---------- The top bar's search (common.md, Search) ----------


class OrganizationFound(BaseModel):
    id: int
    name: str
    industry: str | None


class ContactFound(BaseModel):
    id: int
    name: str
    organization: str | None


class DealFound(BaseModel):
    id: int
    name: str
    organization: str | None
    stage: str


class OrganizationsFound(BaseModel):
    count: int
    results: list[OrganizationFound]


class ContactsFound(BaseModel):
    count: int
    results: list[ContactFound]


class DealsFound(BaseModel):
    count: int
    results: list[DealFound]


class SearchOut(BaseModel):
    """For each kind, how many names match and the first few, in the order the list shows them."""

    organizations: OrganizationsFound
    contacts: ContactsFound
    deals: DealsFound
