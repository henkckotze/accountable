"""The large data set for the speed tests (spec 8): 500 organizations, 2,000 contacts, 1,000 deals
(about 400 open) and 5,000 activities, following the same rules as the sample data and added by the
same made-up teammates."""

import random
from datetime import datetime, timedelta

from backend.constants import CLOSED_STAGES, OPEN_STAGES, USUAL_PROBABILITY
from backend.sample_data import (
    CALLS,
    EMAILS,
    FIRST_NAMES,
    JOB_TITLES,
    LAST_NAMES,
    NOTES,
    Clock,
    Dataset,
    add_history,
    add_who,
    number_positions,
    stage_path,
)

SEED = 1000
INDUSTRIES = [
    "Logistics",
    "Manufacturing",
    "Healthcare",
    "Retail",
    "Construction",
    "Professional services",
    "Education",
    "Software",
]
NAME_START = [
    "North",
    "South",
    "East",
    "West",
    "Bright",
    "Clear",
    "Stone",
    "River",
    "Oak",
    "Maple",
    "Harbour",
    "Summit",
    "Silver",
    "Iron",
    "Green",
    "Red",
    "Blue",
    "Golden",
    "Cedar",
    "Willow",
    "Pine",
    "Elm",
    "Kestrel",
    "Falcon",
    "Heron",
    "Lark",
    "Ash",
    "Birch",
    "Copper",
    "Granite",
]
NAME_END = [
    "Logistics",
    "Freight",
    "Foods",
    "Clinics",
    "Dental",
    "Builders",
    "Homes",
    "Legal",
    "Partners",
    "Consulting",
    "Academy",
    "College",
    "Analytics",
    "Labs",
    "Software",
    "Outdoor",
    "Stores",
    "Fabrication",
    "Precision",
    "Health",
]
DEAL_WORDS = [
    "Laptop refresh",
    "Network upgrade",
    "Server replacement",
    "Support contract",
    "Wi-Fi survey",
    "Scanner rollout",
    "Printer fleet",
    "CCTV install",
    "Phone system",
    "Backup service",
    "Tablet rollout",
    "Firewall upgrade",
    "Training days",
    "Kiosk install",
    "Monitoring sensors",
]
STAGE_COUNTS = {"new": 110, "qualified": 100, "proposal": 100, "negotiation": 90, "won": 400, "lost": 200}
DESCRIPTIONS = {"call": CALLS, "email": EMAILS, "note": NOTES}


def build_large(now: datetime) -> Dataset:
    rng = random.Random(SEED)
    t = Clock(now)
    data = Dataset()

    names = [f"{a} {b}" for a in NAME_START for b in NAME_END]
    rng.shuffle(names)
    for i, name in enumerate(names[:500], start=1):
        created = t.at(t.day(-rng.randint(400, 900)), rng.randint(540, 1020))
        site = f"{name.lower().replace(' ', '')}{i}.example"
        data.organizations.append(
            {
                "id": i,
                "name": name,
                "website": f"https://{site}",
                "industry": rng.choice(INDUSTRIES),
                "notes": "Generated for the speed tests." if i % 3 else None,
                "created_at": created,
                "updated_at": created,
            }
        )

    people = [f"{a} {b}" for a in FIRST_NAMES for b in LAST_NAMES]
    rng.shuffle(people)
    status: dict[int, str] = {}
    for i, name in enumerate(people[:2000], start=1):
        org_id = rng.randint(1, 500) if i % 13 else None
        created = t.at(t.day(-rng.randint(30, 700)), rng.randint(540, 1020))
        first, last = name.lower().split()
        status[i] = rng.choice(("lead", "lead", "qualified"))
        data.contacts.append(
            {
                "id": i,
                "name": name,
                "email": f"{first}.{last}{i}@people{i % 97}.example",
                "phone": f"(555) 010-{i:04d}",
                "job_title": rng.choice(JOB_TITLES),
                "organization_id": org_id,
                "status": status[i],
                "created_at": created,
                "updated_at": created,
            }
        )

    customer_since: dict[int, datetime] = {}
    deal_id = 0
    for stage, count in STAGE_COUNTS.items():
        for _ in range(count):
            deal_id += 1
            contact = data.contacts[rng.randint(0, 1999)]
            if stage in CLOSED_STAGES:
                close = t.day(-rng.randint(0, 700))
                created = t.at(close - timedelta(days=rng.randint(20, 120)), rng.randint(540, 960))
                end = t.at(close, rng.randint(600, 1050))
            else:
                close = t.day(rng.randint(-30, 180))
                created = t.at(t.day(-rng.randint(10, 300)), rng.randint(540, 960))
                end = max(t.at(t.day(-rng.randint(1, 9)), rng.randint(540, 1050)), created + timedelta(hours=2))
            deal = {
                "id": deal_id,
                "name": f"{rng.choice(DEAL_WORDS)} {deal_id}",
                "organization_id": contact["organization_id"],
                "main_contact_id": contact["id"],
                "stage": stage,
                "value": rng.randint(20, 1500) * 100,
                "probability": USUAL_PROBABILITY[stage] if rng.random() > 0.05 else rng.randint(5, 95),
                "close_date": close,
                "position": 0,
                "created_at": created,
                "updated_at": created,
            }
            if stage in CLOSED_STAGES:
                deal["probability"] = USUAL_PROBABILITY[stage]
            data.deals.append(deal)
            lost_from = rng.choice(OPEN_STAGES) if stage == "lost" else None
            add_history(data, deal, stage_path(stage, lost_from, rng), created, end, rng, customer_since, status)

    open_deals = [d for d in data.deals if d["stage"] in OPEN_STAGES]
    closed = sorted((d for d in data.deals if d["stage"] in CLOSED_STAGES), key=lambda d: d["close_date"], reverse=True)
    data.deals = open_deals + closed
    number_positions(data)
    data.deals.sort(key=lambda d: d["id"])
    for contact in data.contacts:
        contact["status"] = status[contact["id"]]

    for i in range(5000):
        type_ = rng.choice(("call", "email", "note"))
        if i % 2:
            deal = data.deals[rng.randint(0, 999)]
            target = {"deal_id": deal["id"], "contact_id": None}
            start = deal["created_at"]
        else:
            contact = data.contacts[rng.randint(0, 1999)]
            target = {"deal_id": None, "contact_id": contact["id"]}
            start = contact["created_at"]
        span = max((t.now - timedelta(minutes=10) - start).total_seconds(), 60)
        when = start + timedelta(seconds=rng.uniform(0, span))
        follow_up = None
        done = False
        if i % 15 == 0:
            follow_up = t.day(rng.randint(-30, 30))
            done = rng.random() < 0.3
        data.activities.append(
            {
                "type": type_,
                **target,
                "description": rng.choice(DESCRIPTIONS[type_]),
                "occurred_at": when,
                "follow_up_date": follow_up,
                "follow_up_done": done,
                "created_at": when,
                "updated_at": when,
            }
        )
    add_who(data, now, SEED + 1)
    return data
