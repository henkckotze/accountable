"""The calculations against shared/calculation-examples.json, the same examples the frontend checks."""

import json
from datetime import date
from pathlib import Path

import pytest

from backend.constants import USUAL_PROBABILITY
from backend.rules.dashboard import expected_revenue, total_expected
from backend.rules.followups import follow_up_state, is_late

EXAMPLES = json.loads((Path(__file__).resolve().parents[2] / "shared" / "calculation-examples.json").read_text())
TODAY = date.fromisoformat(EXAMPLES["today"])


def test_usual_probabilities():
    assert USUAL_PROBABILITY == EXAMPLES["usual_probability"]


@pytest.mark.parametrize("example", EXAMPLES["expected_revenue"])
def test_expected_revenue(example):
    assert expected_revenue(example["value"], example["probability"]) == pytest.approx(example["expected"])


@pytest.mark.parametrize("example", EXAMPLES["totals"])
def test_totals_add_the_exact_amounts(example):
    pairs = [(d["value"], d["probability"]) for d in example["deals"]]
    assert sum(v for v, _ in pairs) == example["value"]
    assert total_expected(pairs) == pytest.approx(example["expected"])


def test_a_total_ending_in_point_five_is_sent_exactly():
    example = next(t for t in EXAMPLES["totals"] if t["expected"] % 1 == 0.5)
    assert total_expected([(d["value"], d["probability"]) for d in example["deals"]]) == example["expected"]


@pytest.mark.parametrize("example", EXAMPLES["lateness"])
def test_lateness(example):
    assert is_late(example["stage"], date.fromisoformat(example["close_date"]), TODAY) is example["late"]


@pytest.mark.parametrize("example", EXAMPLES["follow_ups"])
def test_follow_up_states(example):
    due = date.fromisoformat(example["follow_up_date"]) if example["follow_up_date"] else None
    assert follow_up_state(due, example["done"], TODAY) == example["state"]
