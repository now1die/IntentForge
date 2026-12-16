import pytest

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_context import Example
from ai.intention_math_development import experiment_mathematical
from ai.intention_quotient_development import OPERATORS, ROUND
from ai.specification import INT_MAX, INT_MIN
from benchmarks.phase15_quotient_development import authored_cases, compare
from vm.behavioral_executor import MiniCOracle


@pytest.mark.parametrize("case,expected", list(authored_cases()))
def test_quotient_repairs_use_disjoint_witnesses_and_leave_controls_clean(case, expected):
    result = compare(MiniCOracle(), case, expected)
    variant = result["defect"]["quotient"]
    assert variant["metrics"]["top1"]
    assert OPERATORS.intersection(variant["operators"])
    assert variant["decision"] == "ABSTAIN"
    assert result["control"]["quotient"]["status"] == "constraints_already_agree"
    assert not result["control"]["quotient"]["outcomes"]


def test_rounding_uses_checked_remainders_on_signed_and_boundary_inputs():
    source = "int f(int n,int d){int quotient=n/d;return quotient;}"
    supplied = ((-5, 2), (5, -2), (-6, 2), (11, 4), (0, -3))
    report = experiment_mathematical(source, "f", tuple(Example(args, args[0] // args[1]) for args in supplied),
                                     normalize=True, quotients=True)
    alternatives = [candidate for candidate in report["candidates"]
                    if any(edit["action"] == ROUND for edit in candidate["edits"])]
    assert alternatives
    oracle = MiniCOracle()
    candidate = alternatives[0]["source"]
    held = tuple(Vector(arguments=(n, d), expected=n // d)
                 for n, d in ((INT_MIN, 7), (INT_MAX, -9), (INT_MAX, 3), (INT_MIN, -3), (-4, -9)))
    assert oracle.verify(candidate, "f", held, ExecutionLimits()).status == Status.MATCHES_SUPPLIED_TESTS
    for vector, issue in ((Vector(arguments=(3, 0), expected=0), "DIVISION_BY_ZERO"),
                          (Vector(arguments=(INT_MIN, -1), expected=0), "INTEGER_OVERFLOW")):
        assert oracle.verify(candidate, "f", (vector,), ExecutionLimits()).execution.issue.code == issue


def test_rounding_rejects_reassigned_and_shadowed_initializer_operands():
    examples = tuple(Example(args, args[0] // args[1]) for args in ((-7, 2), (-8, 2), (7, 2)))
    for source in (
        "int f(int n,int d){int q=n/d;n++;return q;}",
        "int f(int n,int d){int q=n/d;{int n=4;return q;}}",
    ):
        report = experiment_mathematical(source, "f", examples, normalize=True, quotients=True)
        assert all(edit["action"] != ROUND for candidate in report["candidates"] for edit in candidate["edits"])


def test_quotient_hypotheses_need_labelled_witnesses():
    source = "int f(int n,int d){int q=n/d;int r=n%d;return 3*q+r;}"
    report = experiment_mathematical(source, "f", normalize=True, quotients=True)
    assert report["decision"] == "ABSTAIN"
    assert not report["candidates"]
    assert not any(row["operator"] in OPERATORS for row in report["hypotheses"])
