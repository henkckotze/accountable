"""The Copilot's tools in shared/copilot-tools.json (Z6, Z9): each one reaches a route the app has,
and none deletes, changes the company settings, signs in or calls the Copilot itself. The routes
come from the app's own list, so a route renamed later fails here."""

import re
from itertools import product
from typing import Any

import pytest
from accountable.copilot import tools
from accountable.main import app

TOOLS = tools.listed()
DESCRIBED = app.openapi()["paths"]
# The app's routes in the order it tries them, each with the pattern its path matches.
ROUTES = [(path, re.compile("^" + re.sub(r"\{[^}]+\}", "[^/]+", path) + "$")) for path in DESCRIBED]
JSON_TYPES = {"object", "array", "string", "integer", "number", "boolean", "null"}
PYTHON_TYPES: dict[str, Any] = {"string": str, "integer": int, "boolean": bool}


def addresses(tool: dict[str, Any]) -> list[str]:
    """Every address the tool can reach: each choice for a placeholder that has choices, and 1 for an id."""
    properties = tool["parameters"]["properties"]
    placeholders = re.findall(r"\{([^}]+)\}", tool["path"])
    choices = [properties[name].get("enum", ["1"]) for name in placeholders]
    found = []
    for picked in product(*choices):
        address = tool["path"]
        for name, value in zip(placeholders, picked, strict=True):
            address = address.replace(f"{{{name}}}", str(value))
        found.append(f"/api{address}")
    return found


def route_reached(method: str, address: str) -> str | None:
    """The route the app would send this request to: the first whose path matches and takes the method."""
    for path, pattern in ROUTES:
        if pattern.match(address) and method.lower() in DESCRIBED[path]:
            return path
    return None


REACHED = [
    (tool["name"], tool["method"], route_reached(tool["method"], address))
    for tool in TOOLS
    for address in addresses(tool)
]


def schema_problems(schema: dict[str, Any], where: str) -> list[str]:
    """What's wrong with this JSON Schema, for the parts the tools use."""
    kind = schema.get("type")
    if kind not in JSON_TYPES:
        return [f"{where} has no type, or one JSON Schema doesn't know: {kind!r}"]
    problems = [
        f"{where} has {value!r} among its choices, which isn't a {kind}"
        for value in schema.get("enum", [])
        if kind in PYTHON_TYPES and not isinstance(value, PYTHON_TYPES[kind])
    ]
    if kind == "object":
        properties = schema.get("properties", {})
        problems += [
            f"{where} requires {name}, which it doesn't list"
            for name in schema.get("required", [])
            if name not in properties
        ]
        for name, inner in properties.items():
            problems += schema_problems(inner, f"{where}.{name}")
    if kind == "array":
        problems += schema_problems(schema.get("items", {}), f"{where}[]")
    return problems


def test_the_tools_were_found():
    assert len(TOOLS) > 50
    assert {"find_deals", "move_deal", "record_payment"} <= tools.names()


def test_the_names_are_unique():
    names = [tool["name"] for tool in TOOLS]
    assert len(names) == len(set(names))


@pytest.mark.parametrize(("name", "method", "reached"), REACHED, ids=[f"{n}-{r}" for n, _, r in REACHED])
def test_every_tool_reaches_a_route_the_app_has_with_its_method(name, method, reached):
    assert reached is not None, f"{name}'s {method} reaches no route of the app's"


def test_no_tool_deletes_changes_the_settings_signs_in_or_calls_the_copilot():
    for name, method, reached in REACHED:
        assert method != "DELETE", name
        assert (method, reached) != ("PATCH", "/api/settings"), name
        assert not str(reached).startswith(("/api/local/", "/api/copilot")), name


def test_every_read_is_a_get_and_every_post_and_patch_is_a_change():
    for tool in TOOLS:
        assert tool["kind"] in ("read", "change"), tool["name"]
        assert tool["method"] == ("GET" if tool["kind"] == "read" else tool["method"]), tool["name"]
        if tool["method"] in ("POST", "PATCH"):
            assert tool["kind"] == "change", tool["name"]


@pytest.mark.parametrize("tool", TOOLS, ids=[tool["name"] for tool in TOOLS])
def test_each_tool_is_described_for_the_model_and_the_panel(tool):
    assert tool["label"].strip() and tool["description"].strip()
    assert tool["parameters"]["type"] == "object"
    assert schema_problems(tool["parameters"], tool["name"]) == []


@pytest.mark.parametrize("tool", TOOLS, ids=[tool["name"] for tool in TOOLS])
def test_each_placeholder_and_query_is_one_of_the_tools_arguments(tool):
    arguments = set(tool["parameters"]["properties"])
    assert set(re.findall(r"\{([^}]+)\}", tool["path"])) <= arguments
    assert set(tool.get("query", [])) <= arguments
    assert not tool.get("query") or tool["kind"] == "read"
    assert not tool.get("fixed") or tool["kind"] == "change"


def test_the_tools_that_share_a_route_are_kept_apart_by_their_arguments():
    by_name = {tool["name"]: tool for tool in TOOLS}
    assert "stage" not in by_name["edit_deal"]["parameters"]["properties"]
    assert set(by_name["move_deal"]["parameters"]["properties"]) == {"deal_id", "stage"}
    assert "active" not in by_name["edit_product"]["parameters"]["properties"]
    assert by_name["archive_product"]["fixed"] == {"active": False}
    assert by_name["restore_product"]["fixed"] == {"active": True}
    assert "paid_on" not in by_name["edit_bill"]["parameters"]["properties"]
    assert by_name["mark_bill_unpaid"]["fixed"] == {"paid_on": None}


def test_the_model_is_given_every_tool_with_its_arguments_and_nothing_of_the_browsers():
    given = tools.for_the_model()
    assert [entry["function"]["name"] for entry in given] == [tool["name"] for tool in TOOLS]
    for entry in given:
        assert entry["type"] == "function"
        assert set(entry["function"]) == {"name", "description", "parameters"}


def test_the_schema_check_finds_what_it_should():
    broken = {
        "type": "object",
        "properties": {"stage": {"type": "string", "enum": ["new", 3]}, "lines": {"type": "array", "items": {}}},
        "required": ["deal_id"],
    }
    problems = schema_problems(broken, "tool")
    assert any("requires deal_id" in problem for problem in problems)
    assert any("3" in problem for problem in problems)
    assert any("tool.lines[]" in problem for problem in problems)
