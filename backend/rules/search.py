"""The top bar's search (common.md, Search): organizations, contacts and deals by part of their name.

Names are matched by their name_key (tables.search_key), with the typed text's key, so case and accents
match the same on SQLite and Postgres. The results are sorted here rather than by the database, so the
order is the same on both, whatever Postgres's collation.
"""

from sqlalchemy import Connection, Select, select

from backend.tables import contacts, deals, organizations, search_key

SHOWN = 5  # results shown in each group


def _found(conn: Connection, query: Select, key: str) -> dict:
    """How many rows the query finds, and the first SHOWN: names that start with the text first, then the
    rest, each A to Z by their key, then oldest first."""
    rows = conn.execute(query).mappings().all()
    ordered = sorted(rows, key=lambda r: (not r["name_key"].startswith(key), r["name_key"], r["id"]))
    results = [{k: v for k, v in row.items() if k != "name_key"} for row in ordered[:SHOWN]]
    return {"count": len(rows), "results": results}


def search(conn: Connection, text: str) -> dict:
    """The matches for each kind. Text with nothing but spaces matches nothing."""
    key = search_key(text.strip())
    if not key:
        return {kind: {"count": 0, "results": []} for kind in ("organizations", "contacts", "deals")}
    org_name = organizations.c.name.label("organization")
    return {
        "organizations": _found(
            conn,
            select(organizations.c.id, organizations.c.name, organizations.c.name_key, organizations.c.industry).where(
                organizations.c.name_key.contains(key, autoescape=True)
            ),
            key,
        ),
        "contacts": _found(
            conn,
            select(contacts.c.id, contacts.c.name, contacts.c.name_key, org_name)
            .select_from(contacts.outerjoin(organizations, contacts.c.organization_id == organizations.c.id))
            .where(contacts.c.name_key.contains(key, autoescape=True)),
            key,
        ),
        "deals": _found(
            conn,
            select(deals.c.id, deals.c.name, deals.c.name_key, org_name, deals.c.stage)
            .select_from(deals.outerjoin(organizations, deals.c.organization_id == organizations.c.id))
            .where(deals.c.name_key.contains(key, autoescape=True)),
            key,
        ),
    }
