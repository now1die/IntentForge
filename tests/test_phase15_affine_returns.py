import pytest

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_affine_returns import OPERATOR, experiment_affine_returns
from ai.intention_context import Example, Requirement
from ai.intention_phase15_bounded import experiment_bounded
from ai.intention_phase15_contractual import experiment_contractual
from benchmarks.phase15_evaluate import shipped
from vm.behavioral_executor import MiniCOracle


@pytest.mark.parametrize(("source", "expected", "inputs", "held", "replacements"), [
    ("int f(int x,int y){return x*2 + y*3 + 4;}",
     lambda x, y: 6 * x - 2 * y + 4,
     ((1, 1), (2, 1), (1, 2), (-2, 3)), ((0, 0), (8, -3), (-9, 5), (20, 6)),
     {"(6)", "(-2)"}),
    ("int f(int x){int result=3*x+2;return result;}",
     lambda x: 3 * x + 8,
     ((1,), (4,), (-3,), (0,)), ((-14,), (6,), (8,), (15,)), {"(8)"}),
    ("int f(int a,int b){return -3*a - 4*b;}",
     lambda a, b: -7 * a + 6 * b,
     ((0, 1), (1, 0), (2, 1), (1, -1)), ((-8, -8), (2, 4), (4, 2), (0, 0)),
     {"(-7)", "(-6)"}),
])
def test_checked_affine_literal_repair_recovers_held_out_returns(source, expected, inputs, held, replacements):
    examples = tuple(Example(args, expected(*args)) for args in inputs)
    report = experiment_affine_returns(source, "f", examples)
    candidate, = report["candidates"]
    assert {edit["replacement"] for edit in candidate["edits"]} == replacements
    assert all(edit["action"] == OPERATOR and len(edit["evidence"]) >= 2 for edit in candidate["edits"])
    assert candidate["validation"] == "compiler_valid_and_static_agreement"
    holdouts = tuple(Vector(arguments=args, expected=expected(*args)) for args in held)
    oracle = MiniCOracle()
    verdict = oracle.verify(candidate["source"], "f", holdouts, ExecutionLimits())
    assert verdict.status == Status.MATCHES_SUPPLIED_TESTS

    requirement = Requirement(examples=examples)
    baselines = (
        shipped(source, "f", examples, "examples"),
        experiment_contractual(source, "f", requirement)["candidates"],
        experiment_bounded(source, "f", requirement)["candidates"],
    )
    assert all(not pool for pool in baselines)


@pytest.mark.parametrize(("source", "examples", "status"), [
    ("int f(int x){return 2*x+3*x;}", (Example((1,), 8), Example((4,), 32), Example((-3,), -24)), "no_compatible_edit"),
    ("int f(int x){return x*x+1;}", (Example((1,), 9), Example((4,), 24), Example((-3,), 17)), "no_compatible_edit"),
    ("int f(int x,int y){return x*2+y*3;}",
     tuple(Example((x, x), 7 * x + 1) for x in (1, 2, 4, 5)), "no_compatible_edit"),
    ("int f(int x){return 2*x+3;}", (Example((1,), 5), Example((2,), 7), Example((-3,), -3)), "constraints_already_agree"),
    ("int f(int x){return 2*x+3;}", (), "insufficient_examples"),
])
def test_affine_trial_abstains_on_ambiguous_unsupported_or_correct_sources(source, examples, status):
    evidence = experiment_affine_returns(source, "f", examples)
    assert evidence["status"] == status
    assert evidence["candidates"] == []
