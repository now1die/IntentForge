import json
from time import monotonic

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_boolean_development import boolean_models, guard_sites
from ai.intention_context import Example, build_context
from ai.intention_math_development import experiment_mathematical
from benchmarks.phase15_boolean_development import authored, evaluation
from vm.behavioral_executor import MiniCOracle


def test_checked_boolean_projection_preserves_short_circuit_and_rejects_mixed_types():
    source = "int f(int n,int d){if((d!=0 && n/d>1)==(n>0))return 1;return 0;}"
    examples = (Example((3, 0), 0), Example((5, 2), 1), Example((-3, 0), 1))
    report = experiment_mathematical(source, "f", examples, multi_exit=True, boolean=True)
    assert report["status"] == "constraints_already_agree"
    assert report["decision"] == "ABSTAIN"
    assert not report["candidates"]
    vectors = tuple(Vector(arguments=row.args, expected=row.expected_return) for row in examples)
    assert MiniCOracle().verify(source, "f", vectors, ExecutionLimits()).status == Status.MATCHES_SUPPLIED_TESTS
    mixed = source.replace("==(n>0)", "==n")
    assert experiment_mathematical(mixed, "f", examples, boolean=True)["status"] == "compiler_invalid"


def test_guard_reduction_does_not_drop_potentially_faulting_short_circuit_operands():
    source = "int f(int n,int d){if(d!=0 && n/d>1)return 1;return 0;}"
    examples = (Example((3, 0), 1), Example((5, 2), 1), Example((-3, 2), 0))
    report = experiment_mathematical(source, "f", examples, multi_exit=True, boolean=True)
    assert all(row["operator"] != "checked_guard_reduction" for row in report["hypotheses"])


def test_equivalent_guard_operands_share_one_alternative():
    context = build_context("int f(int x){if((x>0)&&(0<x))return 8;return 2;}")
    program, model = boolean_models(context, "f", monotonic() + 1)
    sites = guard_sites(context, program, model)
    assert len(sites) == 1
    assert "x>0" in sites[0].edit.replacement


def test_authored_boolean_repairs_and_same_pool_ordering():
    records = evaluation(tuple(("authored", *row) for row in authored()), MiniCOracle())["authored"]
    assert records == json.loads(json.dumps(records))
    for name in ("compare-predicate-results", "reduce-definitely-assigned-guard"):
        row = records[name]
        repair = row["defect"]["boolean"]
        assert repair["generation"]["pool_exact"]
        assert repair["ranking"]["emitted"]["top1"]
        assert repair["decision"] == "ABSTAIN"
        assert row["control"]["boolean"]["generation"]["abstained"]
        pool_ids = {candidate["id"] for candidate in repair["pool"]}
        assert all(set(ranking["order"]) == pool_ids for ranking in repair["ranking"].values())
    assert records["guard-and-independent-exit"]["defect"]["boolean"]["separating_probes"] > 0
