"""The Copilot's tools, from shared/copilot-tools.json, which the browser runs and the model is given (Z6)."""

import json
from functools import cache
from typing import Any

from accountable import db

LISTED = db.ROOT / "shared" / "copilot-tools.json"


@cache
def listed() -> list[dict[str, Any]]:
    """Every tool as the file lists it, read once."""
    return json.loads(LISTED.read_text(encoding="utf-8"))["tools"]


@cache
def names() -> frozenset[str]:
    return frozenset(tool["name"] for tool in listed())


def for_the_model() -> list[dict[str, Any]]:
    """The tools as OpenRouter's chat completions take them: a name, what it's for and its arguments."""
    return [
        {
            "type": "function",
            "function": {"name": tool["name"], "description": tool["description"], "parameters": tool["parameters"]},
        }
        for tool in listed()
    ]
