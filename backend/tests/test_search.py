"""The top bar's search (common.md, Search): any organization, contact or deal by part of its name, in any
case, the same on SQLite and Postgres (criterion 4)."""

import unicodedata

from sqlalchemy import select

from backend import clock
from backend.sample_data import build_sample, write
from backend.tables import contacts, deals, organizations, search_key
from backend.tests import builders as b

EMPTY = {"count": 0, "results": []}


def names(found: dict) -> list[str]:
    return [result["name"] for result in found["results"]]


def test_part_of_a_name_finds_it_in_any_case(api):
    brightline = api.org("Brightline Logistics", industry="Logistics")
    sarah = api.contact("Sarah Chen", organization_id=brightline["id"])
    api.deal(sarah["id"], "Brightline renewal", organization_id=brightline["id"], stage="proposal")
    api.contact("Ravi Patel")

    found = api.get("/search", q="IGHTL")
    assert found["organizations"] == {
        "count": 1,
        "results": [{"id": brightline["id"], "name": "Brightline Logistics", "industry": "Logistics"}],
    }
    assert found["deals"]["results"] == [
        {
            "id": found["deals"]["results"][0]["id"],
            "name": "Brightline renewal",
            "organization": "Brightline Logistics",
            "stage": "proposal",
        }
    ]
    # Only names: Sarah's organization is called Brightline, but her name doesn't match.
    assert found["contacts"] == EMPTY

    chen = api.get("/search", q="chen")
    assert chen["contacts"]["results"] == [
        {"id": sarah["id"], "name": "Sarah Chen", "organization": "Brightline Logistics"}
    ]


def test_a_result_with_no_organization_or_industry_says_so(api):
    api.org("Quillsoft")
    ravi = api.contact("Ravi Patel")
    api.deal(ravi["id"], "Quill pilot")
    found = api.get("/search", q="quill")
    assert found["organizations"]["results"][0]["industry"] is None
    assert found["deals"]["results"][0]["organization"] is None
    assert api.get("/search", q="ravi")["contacts"]["results"][0]["organization"] is None


def test_letters_with_accents_match_in_any_case(api):
    api.org("ÉCOLE Lumière")
    api.contact("Jürgen Straße")
    assert names(api.get("/search", q="école")["organizations"]) == ["ÉCOLE Lumière"]
    assert names(api.get("/search", q="LUMIÈRE")["organizations"]) == ["ÉCOLE Lumière"]
    # Case-folding, not just lower case: "ß" is "ss".
    assert names(api.get("/search", q="STRASSE")["contacts"]) == ["Jürgen Straße"]
    # An accent typed as a separate mark finds the same names as one typed with its letter.
    decomposed = unicodedata.normalize("NFD", "école")
    assert decomposed != "école"
    assert names(api.get("/search", q=decomposed)["organizations"]) == ["ÉCOLE Lumière"]


def test_percent_and_underscore_match_only_themselves(api):
    api.org("100% Uptime")
    api.org("Fifty Uptime")
    api.org("snake_case Labs")
    api.org("snakes Case Labs")
    assert names(api.get("/search", q="0%")["organizations"]) == ["100% Uptime"]
    assert names(api.get("/search", q="%")["organizations"]) == ["100% Uptime"]
    assert names(api.get("/search", q="e_c")["organizations"]) == ["snake_case Labs"]
    assert api.get("/search", q="_")["organizations"]["count"] == 1


def test_names_that_start_with_the_text_come_first_then_the_rest_each_a_to_z(api):
    for name in ["Northgate", "Ashby North", "north star", "Fairway Northern", "Northbound", "Banner North"]:
        api.org(name)
    # A space comes before any letter, as in a dictionary.
    assert names(api.get("/search", q="north")["organizations"]) == [
        "north star",
        "Northbound",
        "Northgate",
        "Ashby North",
        "Banner North",
    ]


def test_each_group_counts_every_match_and_shows_the_first_5(api):
    sarah = api.contact("Sarah Chen")
    for i in range(7):
        api.contact(f"Ann Example {i}")
    for i in range(3):
        api.deal(sarah["id"], f"Example deal {i}")
    found = api.get("/search", q="example")
    assert found["contacts"]["count"] == 7
    assert names(found["contacts"]) == [f"Ann Example {i}" for i in range(5)]
    assert found["deals"]["count"] == 3
    assert len(found["deals"]["results"]) == 3
    assert found["organizations"] == EMPTY


def test_the_same_name_twice_comes_oldest_first(api):
    first = api.org("Harbour Freight")
    second = api.org("Harbour Freight")
    assert [r["id"] for r in api.get("/search", q="harbour")["organizations"]["results"]] == [first["id"], second["id"]]


def test_a_renamed_record_is_found_by_its_new_name_and_not_its_old_one(api):
    org = api.org("Brightline Logistics")
    sarah = api.contact("Sarah Chen")
    deal = api.deal(sarah["id"], "Brightline renewal")
    api.patch(f"/organizations/{org['id']}", {"name": "Zephyr Freight"})
    api.patch(f"/contacts/{sarah['id']}", {"name": "Sarah Okafor"})
    api.patch(f"/deals/{deal['id']}", {"name": "Zephyr renewal", "stage": "qualified"})

    assert names(api.get("/search", q="zephyr")["organizations"]) == ["Zephyr Freight"]
    assert names(api.get("/search", q="zephyr")["deals"]) == ["Zephyr renewal"]
    assert names(api.get("/search", q="okafor")["contacts"]) == ["Sarah Okafor"]
    for kind in ("organizations", "deals"):
        assert api.get("/search", q="brightline")[kind] == EMPTY
    assert api.get("/search", q="chen")["contacts"] == EMPTY


def test_an_empty_search_returns_nothing(api):
    api.org("Brightline Logistics")
    nothing = {"organizations": EMPTY, "contacts": EMPTY, "deals": EMPTY}
    assert api.get("/search", q="") == nothing
    assert api.get("/search", q="   ") == nothing
    assert api.get("/search") == nothing


def test_the_text_is_trimmed(api):
    api.org("Brightline Logistics")
    assert names(api.get("/search", q="  brightline ")["organizations"]) == ["Brightline Logistics"]


def test_every_way_a_name_is_written_keeps_its_key_in_step(engine, conn):
    """Adding through the API, the builders and the sample data all set name_key, which the database
    requires, from the name."""
    write(conn, build_sample(clock.now()))
    b.org(conn, "Zürich Partners")
    for table in (organizations, contacts, deals):
        rows = conn.execute(select(table.c.name, table.c.name_key)).all()
        assert rows
        assert all(row.name_key == search_key(row.name) for row in rows), table.name


def test_the_key_is_the_name_in_nfc_form_case_folded():
    assert search_key("ÉCOLE") == "école"
    assert search_key(unicodedata.normalize("NFD", "ÉCOLE")) == "école"
    assert search_key("Straße") == "strasse"
