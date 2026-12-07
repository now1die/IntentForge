import pytest

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_accumulator_repair import OPERATOR, experiment_accumulator
from ai.intention_context import Example
from vm.behavioral_executor import MiniCOracle


@pytest.mark.parametrize(("source", "expected", "training", "holdout", "replacements"), [
    ("int f(int n){int acc=12;for(int i=0;i<n;i++){acc+=i+2;}return acc;}",
     lambda n: 4 + sum(i + 6 for i in range(max(0, n))),
     (0, 1, 2, 5), (-2, 3, 4, 7), {"(4)", "(6)"}),
    ("int f(int n){int acc=9;for(int i=7;n<=i;i--){acc-=3*i;}return acc;}",
     lambda n: -2 - sum(5 * i for i in range(n, 8)),
     (8, 7, 6, 4), (9, 5, 3, -2), {"(-2)", "(5)"}),
])
def test_accumulator_trial_recovers_unique_seed_and_recurrence(source, expected, training, holdout, replacements):
    report = experiment_accumulator(source, "f", tuple(Example((n,), expected(n)) for n in training))
    candidate, = report["candidates"]
    assert {edit["replacement"] for edit in candidate["edits"]} == replacements
    assert all(edit["action"] == OPERATOR and len(edit["evidence"]) == 4 for edit in candidate["edits"])
    vectors = tuple(Vector(arguments=(n,), expected=expected(n)) for n in holdout)
    assert MiniCOracle().verify(candidate["source"], "f", vectors, ExecutionLimits()).status == Status.MATCHES_SUPPLIED_TESTS


@pytest.mark.parametrize(("body", "inputs"), [
    ("acc+=2*i+3*i;", (1, 2, 3, 5)),
    ("if(i==1)break;acc+=2*i+1;", (1, 2, 3, 5)),
    ("acc+=2*i+1;", (1, 2, 3, 65)),
])
def test_accumulator_trial_drops_ambiguous_unstructured_and_over_budget_evidence(body, inputs):
    source = "int f(int n){int acc=0;for(int i=0;i<n;i++){" + body + "}return acc;}"
    examples = tuple(Example((n,), sum(8 * i for i in range(n))) for n in inputs)
    assert experiment_accumulator(source, "f", examples)["candidates"] == []
