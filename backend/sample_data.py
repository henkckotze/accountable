"""The sample data (spec 8): a small B2B business that sells services and equipment to other businesses.

Everything is made up, and websites and emails use the reserved .example domain. The deals are the
chosen mockup's, so the app looks like it. Dates are set relative to the day the data is loaded; the
rest comes from fixed lists and a fixed random seed, so it comes out the same every time. Each deal's
stage history is built from the rules, so the data never contradicts itself.
"""

import calendar
import random
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, time, timedelta
from itertools import pairwise

from sqlalchemy import Connection, Engine, delete, false, func, insert, select

from backend import clock, db, people
from backend.constants import CLOSED_STAGES, OPEN_STAGES, STAGES, USUAL_PROBABILITY
from backend.tables import activities, contacts, deals, events, organizations, with_name_key
from backend.teammates import TEAMMATES

SEED = 20261215
# The mockup's dates are written relative to this day; loading moves them to today.
MOCKUP_TODAY = date(2026, 12, 15)

# ---------- Shared building blocks (also used by large_data.py) ----------


@dataclass
class Dataset:
    organizations: list[dict] = field(default_factory=list)
    contacts: list[dict] = field(default_factory=list)
    deals: list[dict] = field(default_factory=list)
    events: list[dict] = field(default_factory=list)
    activities: list[dict] = field(default_factory=list)


class Clock:
    """Times for generated records: local times of day on given dates, never later than now."""

    def __init__(self, now: datetime):
        self.now = now
        self.today = now.astimezone().date()

    def at(self, day: date, minutes: int) -> datetime:
        """The local time `minutes` after midnight on `day`, in UTC, moved back before now if needed."""
        when = datetime.combine(day, time()).astimezone() + timedelta(minutes=minutes)
        when = when.astimezone(UTC)
        if when > self.now:
            when = self.now - timedelta(minutes=1 + minutes % 50)
        return when

    def day(self, offset: int) -> date:
        return self.today + timedelta(days=offset)


def month_day(today: date, months_ago: int, day: int) -> date:
    """The given day of the month `months_ago` before this one, kept within that month and not after today."""
    year, month = today.year, today.month - months_ago
    while month <= 0:
        month += 12
        year -= 1
    last = calendar.monthrange(year, month)[1]
    result = date(year, month, min(day, last))
    return min(result, today)


def stage_path(stage: str, lost_from: str | None, rng: random.Random) -> list[str]:
    """The stages a deal went through, from New to where it is now, sometimes skipping one."""
    if stage == "lost":
        top = STAGES.index(lost_from or "new")
        path = list(STAGES[: top + 1]) + ["lost"]
    elif stage == "won":
        path = list(OPEN_STAGES) + ["won"]
    else:
        path = list(STAGES[: STAGES.index(stage) + 1])
    # Now and then a deal skipped a middle stage, such as going straight from Qualified to Negotiation.
    middle = [s for s in path[1:-1] if s in ("qualified", "negotiation")]
    if len(path) > 3 and middle and rng.random() < 0.25:
        path.remove(rng.choice(middle))
    return path


def add_history(
    data: Dataset,
    deal: dict,
    path: list[str],
    start: datetime,
    end: datetime,
    rng: random.Random,
    customer_since: dict[int, datetime],
    contact_status: dict[int, str],
) -> None:
    """Adds a stage-change entry for each move on the path, spaced between start and end.

    The last move happens at `end`. A move to Won makes the main contact a customer the first time.
    """
    moves = list(pairwise(path))
    if not moves:
        return
    span = max((end - start).total_seconds(), 3600)
    for i, (from_stage, to_stage) in enumerate(moves):
        if i == len(moves) - 1:
            when = end
        else:
            fraction = (i + 1) / len(moves) * rng.uniform(0.6, 0.95)
            when = start + timedelta(seconds=span * fraction)
        if to_stage == "won" and deal["main_contact_id"] not in customer_since:
            customer_since[deal["main_contact_id"]] = when
            contact_status[deal["main_contact_id"]] = "customer"
            data.events.append(
                {
                    "kind": "became_customer",
                    "deal_id": None,
                    "contact_id": deal["main_contact_id"],
                    "from_stage": None,
                    "to_stage": None,
                    "deal_name": deal["name"],
                    "occurred_at": when,
                }
            )
        data.events.append(
            {
                "kind": "stage_changed",
                "deal_id": deal["id"],
                "contact_id": None,
                "from_stage": from_stage,
                "to_stage": to_stage,
                "deal_name": None,
                "occurred_at": when,
            }
        )
        deal["updated_at"] = max(deal["updated_at"], when)


def add_who(data: Dataset, now: datetime, seed: int) -> None:
    """Each record was added by one of the teammates, and about a third were last changed by another,
    after they were added. It has a random generator of its own, so the rest of the data stays the same."""
    rng = random.Random(seed)
    ids = [teammate.id for teammate in TEAMMATES]
    for row in (*data.organizations, *data.contacts, *data.deals, *data.activities):
        row["created_by"] = row["updated_by"] = rng.choice(ids)
        if rng.random() < 1 / 3:
            row["updated_by"] = rng.choice([i for i in ids if i != row["created_by"]])
            if row["updated_at"] <= row["created_at"]:
                row["updated_at"] = row["created_at"] + (now - row["created_at"]) * rng.uniform(0.2, 0.9)


def number_positions(data: Dataset) -> None:
    """Board positions 0, 1, 2 ... in each column, in the order the deals were listed."""
    counters = {stage: 0 for stage in STAGES}
    for deal in data.deals:
        deal["position"] = counters[deal["stage"]]
        counters[deal["stage"]] += 1


def sequence_resets() -> list:
    """On Postgres, moves each table's id sequence past the ids the data set gives its rows, so the next
    record added doesn't clash with one of them."""
    return [
        select(
            func.setval(
                func.pg_get_serial_sequence(table.name, "id"), func.coalesce(func.max(table.c.id), 0) + 1, false()
            )
        )
        for table in (organizations, contacts, deals, events, activities)
    ]


def write(conn: Connection, data: Dataset) -> None:
    """Replaces every record in the database with the dataset, in the caller's transaction. Everyone who
    has signed in is kept, and the made-up teammates are put back."""
    for table in (events, activities, deals, contacts, organizations):
        conn.execute(delete(table))
    people.put_back_teammates(conn)
    data.events.sort(key=lambda e: e["occurred_at"])  # ids in time order; a customer entry before its move
    for i, event in enumerate(data.events, start=1):
        event["id"] = i
    data.activities.sort(key=lambda a: a["occurred_at"])
    for i, activity in enumerate(data.activities, start=1):
        activity["id"] = i
    for table, rows in (
        (organizations, [with_name_key(row) for row in data.organizations]),
        (contacts, [with_name_key(row) for row in data.contacts]),
        (deals, [with_name_key(row) for row in data.deals]),
        (events, data.events),
        (activities, data.activities),
    ):
        if rows:
            conn.execute(insert(table), rows)
    if conn.dialect.name == "postgresql":
        for statement in sequence_resets():
            conn.execute(statement)


def reset(engine: Engine, dataset: str = "sample") -> None:
    """Puts back the sample data (or the large data set) in one transaction."""
    if dataset == "large":
        from backend.large_data import build_large

        data = build_large(clock.now())
    else:
        data = build_sample(clock.now())
    with db.write(engine) as conn:
        write(conn, data)


# ---------- The sample data ----------

# name, industry, website, notes
ORGANIZATIONS = [
    (
        "Harbourline Freight",
        "Logistics",
        "harbourlinefreight.example",
        "Regional freight forwarder with three depots. Luis runs the depots and Mei Lin looks after IT projects.",
    ),
    (
        "Brightline Logistics",
        "Logistics",
        "brightlinelogistics.example",
        "Long-standing customer. Their main contract renews each January.",
    ),
    (
        "Northgate Logistics",
        "Logistics",
        "northgatelogistics.example",
        "Warehousing and last-mile delivery. Big users of scanners and handhelds.",
    ),
    (
        "Pellham Plastics",
        "Manufacturing",
        "pellhamplastics.example",
        "Injection moulding on two sites. Very price-conscious.",
    ),
    (
        "Calder Precision",
        "Manufacturing",
        "calderprecision.example",
        "CNC machining for aerospace suppliers. Wants monitoring on every machine.",
    ),
    ("Ironbridge Fabrication", "Manufacturing", "ironbridgefab.example", None),
    (
        "Halden Foods",
        "Manufacturing",
        "haldenfoods.example",
        "Food production with cold storage. Audited every spring, so logging matters.",
    ),
    ("Riverside Physio", "Healthcare", "riversidephysio.example", "Three clinics. Small budget, quick decisions."),
    (
        "Meadowvale Clinics",
        "Healthcare",
        "meadowvaleclinics.example",
        "Group of four clinics. Purchasing goes through Grace.",
    ),
    (
        "Clearwater Dental Group",
        "Healthcare",
        "clearwaterdental.example",
        "Five practices. Imaging is their biggest spend.",
    ),
    ("Fairway Outdoor", "Retail", "fairwayoutdoor.example", "Outdoor gear retailer with six stores."),
    ("Oakmont Home Stores", "Retail", "oakmonthome.example", "Home and garden stores. Stocktake every quarter."),
    ("Juniper & Co", "Retail", "juniperandco.example", None),
    ("Kestrel Civil", "Construction", "kestrelcivil.example", "Civil engineering contractor with three depots."),
    (
        "Stonecrest Builders",
        "Construction",
        "stonecrestbuilders.example",
        "Housebuilder. Site offices move every few months.",
    ),
    ("Larchfield Homes", "Construction", "larchfieldhomes.example", "Show homes on four developments."),
    (
        "Whitlock Legal",
        "Professional services",
        "whitlocklegal.example",
        "Law firm with 45 staff. Security matters a lot to them.",
    ),
    (
        "Ashby & Partners",
        "Professional services",
        "ashbypartners.example",
        "Accountants. Busy from January to April, so avoid installs then.",
    ),
    (
        "Tidewater Consulting",
        "Professional services",
        "tidewaterconsulting.example",
        "Management consultants, mostly working remotely.",
    ),
    (
        "Elmstead Academy Trust",
        "Education",
        "elmsteadacademy.example",
        "Three schools. Buys during the summer holidays.",
    ),
    (
        "Brookfield College",
        "Education",
        "brookfieldcollege.example",
        "Further education college. Anything over $50,000 goes to tender.",
    ),
    ("Fernway Analytics", "Software", "fernwayanalytics.example", "Data analytics firm, growing fast."),
    ("Tessellate Labs", "Software", "tessellatelabs.example", None),
    (
        "Quillsoft",
        "Software",
        "quillsoft.example",
        "Accounting software maker. Their support contract renews each January.",
    ),
]

# The deals' main contacts: name, organization, job title.
DEAL_CONTACTS = [
    ("Luis Ortega", "Harbourline Freight", "Depot manager"),
    ("Mei Lin Tan", "Harbourline Freight", "IT manager"),
    ("Sarah Chen", "Brightline Logistics", "Operations director"),
    ("Dev Sharma", "Brightline Logistics", "Fleet manager"),
    ("Marcus Webb", "Northgate Logistics", "Head of operations"),
    ("Rachel Burns", "Northgate Logistics", "Warehouse supervisor"),
    ("Ben Carter", "Pellham Plastics", "Plant manager"),
    ("Robert Ashcroft", "Calder Precision", "Production director"),
    ("Elena Rossi", "Calder Precision", "HR manager"),
    ("Tom Okafor", "Ironbridge Fabrication", "Workshop manager"),
    ("Fatima Khalil", "Halden Foods", "Quality manager"),
    ("Gareth Lowe", "Halden Foods", "Finance director"),
    ("Amara Obi", "Riverside Physio", "Practice manager"),
    ("Grace Mensah", "Meadowvale Clinics", "Purchasing lead"),
    ("Aisha Rahman", "Meadowvale Clinics", "Operations manager"),
    ("Isabel Duarte", "Clearwater Dental Group", "Group practice manager"),
    ("Olivia Grant", "Fairway Outdoor", "Retail operations manager"),
    ("Chloe Dubois", "Oakmont Home Stores", "Stock control manager"),
    ("Jasmine Reid", "Juniper & Co", "Owner"),
    ("Patrick Doyle", "Kestrel Civil", "Plant and equipment manager"),
    ("Owen Fletcher", "Stonecrest Builders", "Site operations manager"),
    ("Ethan Brooks", "Larchfield Homes", "Sales and marketing manager"),
    ("Victor Hale", "Whitlock Legal", "Office manager"),
    ("Lucy Fenwick", "Ashby & Partners", "Partner"),
    ("Priya Natarajan", "Tidewater Consulting", "Chief operating officer"),
    ("Hannah Price", "Elmstead Academy Trust", "Business manager"),
    ("Nora Lindqvist", "Brookfield College", "Head of IT"),
    ("Kofi Asante", "Brookfield College", "Network manager"),
    ("Kenji Mori", "Fernway Analytics", "Head of infrastructure"),
    ("James Holloway", "Fernway Analytics", "Office manager"),
    ("Zoe Hartmann", "Tessellate Labs", "Engineering manager"),
    ("Ravi Patel", "Quillsoft", "IT lead"),
    ("Daniel Kowalski", "Quillsoft", "Chief technology officer"),
    ("Sam Whitaker", None, "Freelance consultant"),
]
# Deal contacts who aren't customers: everyone else on a won deal becomes one through the rules.
QUALIFIED_DEAL_CONTACTS = {"Aisha Rahman", "Elena Rossi", "Dev Sharma"}

# stage, name, main contact, value, close date (as in the mockup), probability set by hand, lost from.
# The organization is the main contact's, except "Home office kit", which has none.
DEALS = [
    ("new", "Dock scanner refresh", "Luis Ortega", 18500, "2027-02-12"),
    ("new", "Shop floor Wi-Fi survey", "Ben Carter", 4200, "2027-01-20"),
    ("new", "Classroom laptops, 120 units", "Hannah Price", 96000, "2027-04-30"),
    ("new", "Managed backup service", "Kenji Mori", 14400, "2027-03-05"),
    ("new", "Point-of-sale upgrade, 6 stores", "Olivia Grant", 38000, "2027-03-15"),
    ("new", "Phone system replacement", "Amara Obi", 7800, "2027-02-10"),
    ("new", "Site CCTV, 3 depots", "Patrick Doyle", 27500, "2027-02-26"),
    ("new", "Home office kit", "Sam Whitaker", 2400, "2027-01-22"),
    ("new", "Developer workstations", "Zoe Hartmann", 31000, "2027-03-19"),
    ("qualified", "Brightline renewal", "Sarah Chen", 64000, "2027-01-29"),
    ("qualified", "Machine monitoring sensors", "Robert Ashcroft", 45500, "2027-02-26"),
    ("qualified", "Handheld stock counters", "Chloe Dubois", 22800, "2026-12-04"),
    ("qualified", "Document management setup", "Victor Hale", 16000, "2027-01-12"),
    ("qualified", "Reception kiosks, 4 sites", "Grace Mensah", 33600, "2027-04-09"),
    ("qualified", "Support contract, year 1", "Ravi Patel", 12000, "2027-01-15", 30),
    ("qualified", "Show home AV fit-out", "Ethan Brooks", 9750, "2027-02-18"),
    ("qualified", "Cold store temperature logging", "Fatima Khalil", 19200, "2027-03-23"),
    ("proposal", "Fleet tablets, 85 units", "Marcus Webb", 71400, "2027-01-22"),
    ("proposal", "Site office network", "Owen Fletcher", 13900, "2026-12-01"),
    ("proposal", "Managed IT, 3 years", "Lucy Fenwick", 54000, "2027-02-08"),
    ("proposal", "Imaging workstation upgrade", "Isabel Duarte", 26300, "2027-01-18"),
    ("proposal", "Library self-service kiosks", "Nora Lindqvist", 41000, "2027-03-26"),
    ("proposal", "Rugged laptops for the workshop", "Tom Okafor", 17600, "2027-02-05", 40),
    ("proposal", "Card terminals, 12 tills", "Jasmine Reid", 8400, "2026-12-30"),
    ("negotiation", "Laptop leasing, 60 seats", "Priya Natarajan", 88000, "2026-12-21"),
    ("negotiation", "Server room rebuild", "Daniel Kowalski", 142000, "2027-01-27"),
    ("negotiation", "Warehouse Wi-Fi extension", "Mei Lin Tan", 23500, "2026-12-10"),
    ("negotiation", "Annual maintenance renewal", "Aisha Rahman", 11200, "2026-11-28"),
    ("negotiation", "Training programme, 40 staff", "Elena Rossi", 6800, "2027-01-08", 90),
    ("negotiation", "Video conferencing rooms", "James Holloway", 29900, "2027-02-03"),
    ("won", "Office printers, 3 floors", "Victor Hale", 12400, "2026-01-14"),
    ("won", "Annual support renewal", "Ravi Patel", 9600, "2026-01-28"),
    ("won", "Warehouse scanners, 40 units", "Marcus Webb", 36000, "2026-02-19"),
    ("won", "Clinic laptops, 25 units", "Grace Mensah", 31250, "2026-03-06"),
    ("won", "Network switch upgrade", "Tom Okafor", 18900, "2026-03-17"),
    ("won", "Staff training days", "Lucy Fenwick", 4500, "2026-03-27"),
    ("won", "Fleet telematics, phase 1", "Luis Ortega", 58000, "2026-04-09"),
    ("won", "Store Wi-Fi, 4 sites", "Olivia Grant", 14800, "2026-04-23"),
    ("won", "Server replacement", "Priya Natarajan", 47500, "2026-05-05"),
    ("won", "CCTV upgrade, head office", "Owen Fletcher", 11200, "2026-05-13"),
    ("won", "Managed print, 2 years", "Nora Lindqvist", 22000, "2026-05-21"),
    ("won", "Barcode printers", "Fatima Khalil", 6300, "2026-05-29"),
    ("won", "Classroom displays, 30 units", "Hannah Price", 54000, "2026-06-11"),
    ("won", "Dental chair tablets", "Isabel Duarte", 8700, "2026-06-24"),
    ("won", "Data centre move", "Daniel Kowalski", 126000, "2026-07-16"),
    ("won", "Site radios, 60 units", "Patrick Doyle", 21600, "2026-08-04"),
    ("won", "POS terminals, 8 tills", "Jasmine Reid", 9800, "2026-08-18"),
    ("won", "Backup appliance", "James Holloway", 15400, "2026-08-27"),
    ("won", "Depot scanners", "Sarah Chen", 44000, "2026-09-03"),
    ("won", "Factory floor tablets", "Robert Ashcroft", 38500, "2026-09-12"),
    ("won", "Remote support plan", "Amara Obi", 5400, "2026-09-22"),
    ("won", "Meeting room AV", "Ethan Brooks", 16900, "2026-09-30"),
    ("won", "Hybrid working kit, 50 seats", "Zoe Hartmann", 67000, "2026-10-08"),
    ("won", "Stockroom label printers", "Chloe Dubois", 7200, "2026-10-21"),
    ("won", "Fleet telematics, phase 2", "Mei Lin Tan", 72000, "2026-11-05"),
    ("won", "Lab PCs, 2 rooms", "Kofi Asante", 28400, "2026-11-12"),
    ("won", "Firewall upgrade", "Victor Hale", 13600, "2026-11-19"),
    ("won", "Handheld scanners, 20 units", "Rachel Burns", 19800, "2026-11-26"),
    ("won", "Support contract renewal", "Lucy Fenwick", 10800, "2026-12-08"),
    ("won", "Time clock kiosks", "Gareth Lowe", 24600, "2026-12-14"),
    ("lost", "Reception refit", "Ethan Brooks", 8200, "2026-01-21", None, "proposal"),
    ("lost", "Phone system, 2 sites", "Ben Carter", 14500, "2026-02-06", None, "qualified"),
    ("lost", "Laptop refresh", "James Holloway", 39000, "2026-02-24", None, "negotiation"),
    ("lost", "Digital signage", "Olivia Grant", 11000, "2026-03-19", None, "new"),
    ("lost", "Warehouse robotics pilot", "Marcus Webb", 150000, "2026-04-15", None, "proposal"),
    ("lost", "Patient Wi-Fi", "Amara Obi", 6400, "2026-05-08", None, "qualified"),
    ("lost", "Fleet dashcams", "Patrick Doyle", 27000, "2026-05-27", None, "proposal"),
    ("lost", "Tablet carts", "Hannah Price", 18200, "2026-06-17", None, "negotiation"),
    ("lost", "CRM migration", "Priya Natarajan", 22500, "2026-07-08", None, "qualified"),
    ("lost", "Shop fit AV", "Jasmine Reid", 5900, "2026-07-29", None, "new"),
    ("lost", "Cold room sensors", "Fatima Khalil", 9300, "2026-08-21", None, "proposal"),
    ("lost", "Rugged tablets", "Owen Fletcher", 24000, "2026-09-16", None, "proposal"),
    ("lost", "Imaging server", "Isabel Duarte", 33000, "2026-10-14", None, "negotiation"),
    ("lost", "Server room cooling", "Ravi Patel", 17800, "2026-11-20", None, "qualified"),
    ("lost", "Fleet tablets pilot", "Dev Sharma", 12600, "2026-12-11", None, "proposal"),
]

# Follow-ups from the mockup: type, description, relates to ("deal" or "contact"), its name, due date.
FOLLOW_UPS = [
    ("call", "Chase the signed order form", "deal", "Annual maintenance renewal", "2026-12-02"),
    ("email", "Send the revised quote with a 3-year option", "deal", "Site office network", "2026-12-07"),
    ("call", "Check budget sign-off for the stock counters", "contact", "Chloe Dubois", "2026-12-09"),
    ("note", "Confirm install dates with the depot manager", "deal", "Warehouse Wi-Fi extension", "2026-12-11"),
    ("email", "Share the Northgate case study", "contact", "Grace Mensah", "2026-12-14"),
    ("call", "Agree the final price for the leasing", "deal", "Laptop leasing, 60 seats", "2026-12-15"),
    ("email", "Send the renewal terms", "deal", "Brightline renewal", "2026-12-16"),
    ("call", "Intro call with their new IT lead", "contact", "Zoe Hartmann", "2026-12-17"),
    ("note", "Prepare a demo kit for the kiosks", "deal", "Library self-service kiosks", "2026-12-18"),
    ("email", "Follow up on the site survey", "contact", "Ben Carter", "2026-12-21"),
    ("call", "Go through the proposal with their finance team", "deal", "Managed IT, 3 years", "2026-12-22"),
    ("email", "Send the holiday support hours", "contact", "Ravi Patel", "2026-12-22"),
]
LATER_FOLLOW_UPS = [
    ("call", "Check how the budget planning for next year is going", "deal", "Classroom laptops, 120 units", 34),
    ("email", "Send the updated sensor specifications", "deal", "Machine monitoring sensors", 21),
    ("note", "Review the kiosk tender documents when they're published", "deal", "Reception kiosks, 4 sites", 45),
    ("call", "Book the site survey for the new depot", "deal", "Site CCTV, 3 depots", 12),
    ("email", "Send the finance options for the server rebuild", "deal", "Server room rebuild", 16),
    ("call", "Quarterly check-in", "contact", "Robert Ashcroft", 28),
]
DONE_FOLLOW_UPS = [
    ("call", "Confirm delivery of the label printers", "deal", "Stockroom label printers", -50),
    ("email", "Send the signed contract copy", "deal", "Fleet telematics, phase 2", -38),
    ("call", "Check the lab PCs are all working", "deal", "Lab PCs, 2 rooms", -27),
    ("email", "Send the firewall handover notes", "deal", "Firewall upgrade", -20),
    ("note", "Arrange training for the kiosk staff", "deal", "Time clock kiosks", -2),
    ("call", "Thank them for the referral", "contact", "Sarah Chen", -60),
    ("email", "Send the year-end support summary", "contact", "Priya Natarajan", -15),
    ("call", "Check the radios arrived at all three depots", "contact", "Patrick Doyle", -95),
    ("note", "Update their billing address", "contact", "Lucy Fenwick", -9),
    ("email", "Send the quote they asked for at the trade show", "contact", "Kenji Mori", -30),
]

FIRST_NAMES = [
    "Adam",
    "Alice",
    "Amelia",
    "Andrew",
    "Anna",
    "Arjun",
    "Beth",
    "Caleb",
    "Carmen",
    "Chris",
    "Clara",
    "Connor",
    "Daisy",
    "David",
    "Diana",
    "Eleanor",
    "Emma",
    "Erik",
    "Felix",
    "Fiona",
    "Freya",
    "George",
    "Hamza",
    "Harriet",
    "Hugo",
    "Imran",
    "Iris",
    "Jack",
    "Jade",
    "Joel",
    "Julia",
    "Kate",
    "Laura",
    "Leo",
    "Liam",
    "Lina",
    "Maya",
    "Megan",
    "Mia",
    "Nathan",
    "Niamh",
    "Noah",
    "Oscar",
    "Paul",
    "Rosa",
    "Ryan",
    "Sofia",
    "Stefan",
    "Tara",
    "Theo",
    "Vera",
    "Will",
    "Yusuf",
    "Zara",
]
LAST_NAMES = [
    "Abbott",
    "Ahmed",
    "Baker",
    "Bennett",
    "Bose",
    "Campbell",
    "Chambers",
    "Clarke",
    "Coleman",
    "Dawson",
    "Ellis",
    "Evans",
    "Fischer",
    "Foster",
    "Garcia",
    "Gill",
    "Hayes",
    "Hughes",
    "Iqbal",
    "Jensen",
    "Kaur",
    "Kelly",
    "Lambert",
    "Lee",
    "Marsh",
    "Mendes",
    "Murphy",
    "Nash",
    "Nielsen",
    "Novak",
    "Osei",
    "Parker",
    "Quinn",
    "Reyes",
    "Russo",
    "Santos",
    "Shah",
    "Silva",
    "Stewart",
    "Sullivan",
    "Thornton",
    "Turner",
    "Vance",
    "Walsh",
    "Ward",
    "Watts",
    "Young",
]
JOB_TITLES = [
    "Office manager",
    "Finance manager",
    "IT support lead",
    "Operations manager",
    "Purchasing manager",
    "Facilities manager",
    "Managing director",
    "Project manager",
    "Site manager",
    "Administrator",
    "Head of finance",
    "Systems administrator",
    "Store manager",
    "Practice manager",
    "Logistics coordinator",
]
PHONE_AREAS = ["212", "312", "415", "617", "713", "206", "303", "404"]

CALLS = [
    "Talked through the delivery timetable",
    "Went through the quote line by line",
    "Checked who signs off the budget",
    "Agreed next steps after the site visit",
    "Answered questions about support hours",
    "Caught up on how the last install went",
    "Discussed payment terms",
    "Walked through the options and prices",
    "Left a voicemail asking for a call back",
    "Confirmed the number of users and sites",
    "Talked about their plans for next year",
    "Went over the warranty terms",
]
EMAILS = [
    "Sent the quote",
    "Sent the revised quote",
    "Sent the product sheets they asked for",
    "Sent a summary of our call",
    "Sent a case study from a similar customer",
    "Sent the contract for signature",
    "Sent the installation checklist",
    "Replied to their questions about lead times",
    "Sent the delivery note and invoice",
    "Sent dates for the site survey",
    "Introduced our support team",
    "Sent the renewal terms",
]
NOTES = [
    "Budget is approved for this quarter",
    "Prefers to be contacted by email",
    "Decision expected after their board meeting",
    "Comparing us with two other suppliers",
    "Happy with the last install",
    "Needs everything delivered before the end of the month",
    "Their finance team asks for three quotes",
    "Mentioned a second site that may need the same",
    "Site visit done: power and network points are fine",
    "Wants a trial unit before committing",
    "Price matters more than brand here",
    "New contact took over from the previous buyer",
]
DESCRIPTIONS = {"call": CALLS, "email": EMAILS, "note": NOTES}


def _slug(text: str) -> str:
    return "".join(ch for ch in text.lower() if ch.isalnum())


def _email(name: str, website: str | None) -> str:
    first, *rest = name.lower().split()
    last = "".join(rest) or "contact"
    domain = website or f"{_slug(name)}.example"
    return f"{first}.{last}@{domain}"


def _phone(rng: random.Random) -> str:
    # 555-01xx numbers are reserved for fiction.
    return f"({rng.choice(PHONE_AREAS)}) 555-01{rng.randint(0, 99):02d}"


def _activity(
    when: datetime,
    type_: str,
    description: str,
    contact_id: int | None = None,
    deal_id: int | None = None,
    follow_up_date: date | None = None,
    done: bool = False,
) -> dict:
    return {
        "type": type_,
        "contact_id": contact_id,
        "deal_id": deal_id,
        "description": description,
        "occurred_at": when,
        "follow_up_date": follow_up_date,
        "follow_up_done": done,
        "created_at": when,
        "updated_at": when,
    }


def build_sample(now: datetime) -> Dataset:
    rng = random.Random(SEED)
    t = Clock(now)
    today = t.today
    data = Dataset()

    # Organizations
    org_ids: dict[str, int] = {}
    org_sites: dict[int, str] = {}
    for i, (name, industry, site, notes) in enumerate(ORGANIZATIONS, start=1):
        created = t.at(t.day(-rng.randint(480, 620)), rng.randint(540, 1020))
        org_ids[name] = i
        org_sites[i] = site
        data.organizations.append(
            {
                "id": i,
                "name": name,
                "website": f"https://{site}",
                "industry": industry,
                "notes": notes,
                "created_at": created,
                "updated_at": created,
            }
        )

    # Contacts: the deals' main contacts first, then the rest of the business's contacts.
    contact_ids: dict[str, int] = {}
    status: dict[int, str] = {}
    for name, org_name, title in DEAL_CONTACTS:
        cid = len(data.contacts) + 1
        org_id = org_ids.get(org_name) if org_name else None
        created = t.at(t.day(-rng.randint(420, 470)), rng.randint(540, 1020))
        contact_ids[name] = cid
        status[cid] = "qualified" if name in QUALIFIED_DEAL_CONTACTS else "lead"
        data.contacts.append(
            {
                "id": cid,
                "name": name,
                "email": _email(name, org_sites.get(org_id) if org_id else None),
                "phone": _phone(rng),
                "job_title": title,
                "organization_id": org_id,
                "status": status[cid],
                "created_at": created,
                "updated_at": created,
            }
        )

    taken = {name for name, _, _ in DEAL_CONTACTS}
    extra_names: list[str] = []
    while len(extra_names) < 56:
        name = f"{rng.choice(FIRST_NAMES)} {rng.choice(LAST_NAMES)}"
        if name not in taken:
            taken.add(name)
            extra_names.append(name)
    org_cycle = list(range(1, len(ORGANIZATIONS) + 1))
    rng.shuffle(org_cycle)
    for i, name in enumerate(extra_names):
        cid = len(data.contacts) + 1
        org_id = org_cycle[i % len(org_cycle)] if i < 49 else None  # 7 more without an organization
        created = t.at(t.day(-rng.randint(10, 400)), rng.randint(540, 1020))
        status[cid] = "qualified" if i % 3 == 0 else "lead"  # 19 qualified, 37 leads
        data.contacts.append(
            {
                "id": cid,
                "name": name,
                "email": _email(name, org_sites.get(org_id) if org_id else None) if rng.random() < 0.9 else None,
                "phone": _phone(rng) if rng.random() < 0.8 else None,
                "job_title": rng.choice(JOB_TITLES),
                "organization_id": org_id,
                "status": status[cid],
                "created_at": created,
                "updated_at": created,
            }
        )

    # Deals, with their stage history
    deal_ids: dict[str, int] = {}
    customer_since: dict[int, datetime] = {}
    contact_of = {c["id"]: c for c in data.contacts}
    for row in DEALS:
        stage, name, contact_name, value, mockup_close = row[:5]
        by_hand = row[5] if len(row) > 5 else None
        lost_from = row[6] if len(row) > 6 else None
        mockup_date = date.fromisoformat(mockup_close)
        if stage in CLOSED_STAGES:
            months_ago = (MOCKUP_TODAY.year * 12 + MOCKUP_TODAY.month) - (mockup_date.year * 12 + mockup_date.month)
            close = month_day(today, months_ago, mockup_date.day)
            created = t.at(close - timedelta(days=rng.randint(25, 110)), rng.randint(540, 960))
            closed_at = t.at(close, rng.randint(600, 1050))
        else:
            close = today + (mockup_date - MOCKUP_TODAY)
            created = t.at(t.day(-rng.randint(12, 120)), rng.randint(540, 960))
            closed_at = t.at(t.day(-rng.randint(1, 9)), rng.randint(540, 1050))
        did = len(data.deals) + 1
        contact_id = contact_ids[contact_name]
        deal = {
            "id": did,
            "name": name,
            "organization_id": contact_of[contact_id]["organization_id"],
            "main_contact_id": contact_id,
            "stage": stage,
            "value": value,
            "probability": by_hand if by_hand is not None else USUAL_PROBABILITY[stage],
            "close_date": close,
            "position": 0,
            "created_at": created,
            "updated_at": created,
        }
        deal_ids[name] = did
        data.deals.append(deal)
        path = stage_path(stage, lost_from, rng)
        end = closed_at if stage in CLOSED_STAGES else max(closed_at, created + timedelta(hours=2))
        add_history(data, deal, path, created, end, rng, customer_since, status)

    # Won and lost columns show the most recent first.
    open_deals = [d for d in data.deals if d["stage"] in OPEN_STAGES]
    closed = sorted((d for d in data.deals if d["stage"] in CLOSED_STAGES), key=lambda d: d["close_date"], reverse=True)
    data.deals = open_deals + closed
    number_positions(data)
    data.deals.sort(key=lambda d: d["id"])

    for contact in data.contacts:
        contact["status"] = status[contact["id"]]
        if contact["id"] in customer_since:
            contact["updated_at"] = max(contact["updated_at"], customer_since[contact["id"]])

    _add_activities(data, rng, t, contact_ids, deal_ids)
    add_who(data, now, SEED + 1)
    return data


def _deal_window(deal: dict, t: Clock) -> tuple[datetime, datetime]:
    """When activities on the deal can have happened: after it was created, and before it closed."""
    start = deal["created_at"]
    if deal["stage"] in CLOSED_STAGES:
        end = min(t.at(deal["close_date"], 17 * 60), t.now - timedelta(minutes=5))
    else:
        end = t.now - timedelta(minutes=30)
    return start, max(end, start + timedelta(minutes=30))


def _between(rng: random.Random, t: Clock, start: datetime, end: datetime) -> datetime:
    """A working-hours time between start and end."""
    day_span = max((end.astimezone().date() - start.astimezone().date()).days, 0)
    for _ in range(10):
        day = start.astimezone().date() + timedelta(days=rng.randint(0, day_span))
        when = t.at(day, rng.randint(8 * 60 + 30, 17 * 60 + 30))
        if start <= when <= end:
            return when
    return start + (end - start) / 2


def _add_activities(data: Dataset, rng: random.Random, t: Clock, contact_ids: dict, deal_ids: dict) -> None:
    deals_by_id = {d["id"]: d for d in data.deals}
    on_deal: dict[int, int] = {d["id"]: 0 for d in data.deals}

    def target(kind: str, name: str) -> dict:
        return {"deal_id": deal_ids[name]} if kind == "deal" else {"contact_id": contact_ids[name]}

    def note_deal(fields: dict) -> None:
        if fields.get("deal_id"):
            on_deal[fields["deal_id"]] += 1

    # Follow-ups due soon or overdue, as in the mockup, logged a few days before they're due.
    for type_, text, kind, name, due in FOLLOW_UPS:
        due_date = t.today + (date.fromisoformat(due) - MOCKUP_TODAY)
        logged = t.at(min(due_date, t.today) - timedelta(days=rng.randint(3, 9)), rng.randint(540, 1020))
        fields = target(kind, name)
        data.activities.append(_activity(logged, type_, text, follow_up_date=due_date, **fields))
        note_deal(fields)

    for type_, text, kind, name, offset in LATER_FOLLOW_UPS:
        logged = t.at(t.day(-rng.randint(1, 10)), rng.randint(540, 1020))
        fields = target(kind, name)
        data.activities.append(_activity(logged, type_, text, follow_up_date=t.day(offset), **fields))
        note_deal(fields)

    for type_, text, kind, name, offset in DONE_FOLLOW_UPS:
        due_date = t.day(offset)
        logged = t.at(due_date - timedelta(days=rng.randint(4, 12)), rng.randint(540, 1020))
        fields = target(kind, name)
        if kind == "deal":
            start, _ = _deal_window(deals_by_id[fields["deal_id"]], t)
            logged = max(logged, start + timedelta(hours=1))
        data.activities.append(_activity(logged, type_, text, follow_up_date=due_date, done=True, **fields))
        note_deal(fields)

    def deal_activity(deal: dict) -> None:
        type_ = rng.choice(("call", "email", "note"))
        start, end = _deal_window(deal, t)
        when = _between(rng, t, start, end)
        data.activities.append(_activity(when, type_, rng.choice(DESCRIPTIONS[type_]), deal_id=deal["id"]))
        on_deal[deal["id"]] += 1

    # Every deal has at least one activity, and about 120 activities are on deals in all.
    for deal in data.deals:
        if on_deal[deal["id"]] == 0:
            deal_activity(deal)
    while sum(on_deal.values()) < 120:
        deal_activity(rng.choice(data.deals))

    # The rest are on contacts, so most contacts have something in their own timeline.
    order = list(data.contacts)
    rng.shuffle(order)
    i = 0
    while len(data.activities) < 210:
        contact = order[i % len(order)]
        i += 1
        type_ = rng.choice(("call", "email", "note"))
        start = max(contact["created_at"], t.now - timedelta(days=150))
        when = _between(rng, t, start, t.now - timedelta(minutes=20))
        data.activities.append(_activity(when, type_, rng.choice(DESCRIPTIONS[type_]), contact_id=contact["id"]))
