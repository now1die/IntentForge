import pytest

from ai.intention_context import Example
from ai.intention_math_development import experiment_mathematical
from benchmarks.phase15_multi_exit_development import authored, replay
from vm.behavioral_executor import MiniCOracle


@pytest.mark.parametrize(("case", "expected", "evidence"), tuple(authored()),
                         ids=[case.family for case, _, _ in authored()])
def test_two_exit_repairs_are_checked_as_one_review_only_candidate(case, expected, evidence):
    result = replay((("authored", case, expected, evidence),), MiniCOracle())["authored"][case.family]
    repair = result["defect"]["multi_exit"]
    assert repair["metrics"]["top1"]
    assert repair["metrics"]["pool_exact"]
    assert repair["decision"] == "ABSTAIN"
    assert result["control"]["multi_exit"]["metrics"]["abstained"]
    if case.family == "guard-and-independent-exit":
        assert repair["probes"] > 0
    if case.family == "zero-guard-and-fallback":
        assert not result["defect"]["state"]["metrics"]["pool_recall"]


def test_a_guard_may_include_agreeing_paths_when_its_alternative_preserves_them():
    source = "int f(int n,int a,int b){int d=a+b;if(n>0)d-=n;return d;}"
    supplied = ((0,1,2),(0,4,0),(0,5,1),(1,2,3),(2,3,1),(3,4,2))
    examples = tuple(Example((n, a, b), a if n == 0 else a+b-n) for n, a, b in supplied)
    report = experiment_mathematical(source, "f", examples, multi_exit=True)
    assert any("{ if ((n) == 0) return a; return d; }" in row["source"] for row in report["candidates"])
    assert report["decision"] == "ABSTAIN"
    assert not experiment_mathematical(source, "f", multi_exit=True)["candidates"]
