import pytest
from fastapi.testclient import TestClient

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_context import Example, Requirement
from ai.intention_phase15_bounded import PROFILE, experiment_bounded
from ai.intention_phase15_contractual import experiment_contractual
from ai.specification import Bounds
from backend.app.main import app
from vm.behavioral_executor import MiniCOracle


@pytest.mark.parametrize(("guard", "cases", "holdout", "stride"), [
    ("n<=0", ((8, -6), (7, 0), (-2, -2)), (30, -5), 7),
    ("n<3", ((9, -3), (8, 2), (10, -2), (0, 0)), (17, -1), 6),
])
def test_solves_direct_countdown_from_return_constraints(guard, cases, holdout, stride):
    source = f"int countdown(int n){{if({guard})return n;return countdown(n-1);}}"
    requirement = Requirement(examples=tuple(Example((argument,), result) for argument, result in cases))
    report = experiment_bounded(source, "countdown", requirement)
    assert report["profile"] == PROFILE and report["decision"] == "ABSTAIN"
    solved, = [
        candidate for candidate in report["candidates"]
        if len(candidate["edits"]) == 1 and candidate["edits"][0]["action"] == "recursive_stride_constraint"
    ]
    assert solved["edits"][0]["replacement"] == str(stride)
    assert solved["edits"][0]["evidence"][0].startswith("cfg:")
    assert not any(candidate["source"] == solved["source"] for candidate in
                   experiment_contractual(source, "countdown", requirement)["candidates"])
    vectors = tuple(Vector(arguments=(argument,), expected=result) for argument, result in (*cases, holdout))
    assert MiniCOracle().verify(solved["source"], "countdown", vectors, ExecutionLimits()).status == Status.MATCHES_SUPPLIED_TESTS


def test_bounded_experiment_abstains_without_consistent_progress_evidence():
    source = "int f(int n){if(n<=0)return n;return f(n-1);}"
    unsupported = Requirement(examples=(Example((-1,), 0), Example((6,), -2)))
    for analysis in (
        experiment_bounded(source, "f"),
        experiment_bounded(source, "f", unsupported),
    ):
        assert analysis["decision"] == "ABSTAIN"
        assert all(edit["action"] != "recursive_stride_constraint"
                   for candidate in analysis["candidates"] for edit in candidate["edits"])


def test_opt_in_does_not_change_default_intention_response():
    client = TestClient(app)
    payload = {"code": "int f(int n){if(n<=0)return n;return f(n-1);}", "engine_version": 13, "mode": "examples",
               "requirement": {"function": "f", "examples": [{"args": [8], "expected_return": -6},
                                                            {"args": [21], "expected_return": 0}]}}
    endpoint = "/v1/intention-analysis"
    baseline = client.post(endpoint, json=payload)
    opt_in = client.post(endpoint, json=payload | {"include_experiment": True, "experiment_profile": PROFILE})
    assert baseline.status_code == opt_in.status_code == 200
    response = opt_in.json()
    assert response.pop("experiment")["profile"] == PROFILE
    assert response == baseline.json()



def test_solves_for_loop_progress_with_unchanged_initial_value():
    source = "int f(int n){for(n=n;n>0;n-=1){}return n;}"
    supplied = ((8,-6), (7,0), (1,-6), (-3,-3))
    examples = Requirement(examples=tuple(Example((argument,), expected) for argument, expected in supplied))
    report = experiment_bounded(source, "f", examples)
    solved, = [
        candidate for candidate in report["candidates"]
        if len(candidate["edits"]) == 1 and candidate["edits"][0]["action"] == "loop_stride_constraint"
    ]
    assert solved["edits"][0]["replacement"] == "7"
    vectors = tuple(Vector(arguments=(argument,), expected=expected) for argument, expected in (*supplied, (44,-5)))
    assert MiniCOracle().verify(solved["source"], "f", vectors, ExecutionLimits()).status == Status.MATCHES_SUPPLIED_TESTS
    assert not any(row["source"] == solved["source"] for row in experiment_contractual(source, "f", examples)["candidates"])
    modified = experiment_bounded(source.replace("n=n", "n=n+1"), "f", examples)
    assert all(edit["action"] != "loop_stride_constraint" for row in modified["candidates"] for edit in row["edits"])


@pytest.mark.parametrize("body", ("n-=1;", "{n-=1;}"))
def test_solves_while_progress_with_one_unconditional_update(body):
    source = f"int f(int n){{while(n>=4){body}return n;}}"
    supplied = ((9, 1), (8, 0), (5, 1), (3, 3))
    examples = Requirement(examples=tuple(Example((argument,), expected) for argument, expected in supplied))
    report = experiment_bounded(source, "f", examples)
    solved, = [
        candidate for candidate in report["candidates"]
        if len(candidate["edits"]) == 1 and candidate["edits"][0]["action"] == "loop_stride_constraint"
    ]
    assert solved["edits"][0]["replacement"] == "4"
    vectors = tuple(Vector(arguments=(argument,), expected=expected) for argument, expected in (*supplied, (26, 2)))
    assert MiniCOracle().verify(solved["source"], "f", vectors, ExecutionLimits()).status == Status.MATCHES_SUPPLIED_TESTS


def test_skips_while_progress_with_an_early_exit():
    source = "int f(int n){while(n>=4){if(n==5)break;n-=1;}return n;}"
    examples = Requirement(examples=(Example((9,), 1), Example((8,), 0)))
    report = experiment_bounded(source, "f", examples)
    assert all(edit["action"] != "loop_stride_constraint" for row in report["candidates"] for edit in row["edits"])


def test_solves_forwarded_helper_stride_with_permuted_arguments_and_returns():
    source = (
        "int drain(int n,int other){while(n>=4)n-=1;return n;}"
        "int entry(int side,int amount){return drain(amount,side);}"
    )
    supplied = (((81, 9), 1), ((9, 8), 0), ((4, 5), 1), ((-2, 3), 3))
    examples = Requirement(examples=tuple(Example(arguments, expected) for arguments, expected in supplied))
    report = experiment_bounded(source, "entry", examples)
    solved, = [
        candidate for candidate in report["candidates"]
        if len(candidate["edits"]) == 1 and candidate["edits"][0]["action"] == "loop_stride_constraint"
    ]
    assert solved["edits"][0]["replacement"] == "4"
    assert solved["edits"][0]["function"] == "drain"
    assert any(ref.startswith("ast:") for ref in solved["edits"][0]["evidence"])
    vectors = tuple(Vector(arguments=args, expected=result) for args, result in (*supplied, ((43, 26), 2)))
    assert MiniCOracle().verify(solved["source"], "entry", vectors, ExecutionLimits()).status == Status.MATCHES_SUPPLIED_TESTS

    for body in ("drain(amount,amount)", "drain(amount,side)+1"):
        unsupported = experiment_bounded(source.replace("drain(amount,side)", body), "entry", examples)
        assert all(edit["action"] != "loop_stride_constraint"
                   for candidate in unsupported["candidates"] for edit in candidate["edits"])


def test_finite_contract_reports_defined_returns_for_every_domain_input():
    source = "int f(int n){return n+1;}"
    requirement = Requirement(function="f", return_expression="n * 2")
    report = experiment_bounded(source, "f", requirement, (Bounds(minimum=-2, maximum=2),))
    assert report["status"] == "compatible_contract"
    candidate, = report["candidates"]
    assert report["contract_domain"] == {
        "status": "checked_returns", "checked": 5, "size": 5, "source_revision": candidate["revision"],
    }
    assert "contract_domain" not in experiment_contractual(source, "f", requirement, (Bounds(minimum=-2, maximum=2),))
    assert report["decision"] == "ABSTAIN"


def test_finite_contract_rejects_faults_away_from_user_examples():
    source = "int divide(int x){return 12/x;}int f(int n){return divide(n)+1;}"
    requirement = Requirement(function="f", return_expression="divide(n)",
                              examples=(Example((-1,), -12), Example((1,), 12)))
    report = experiment_bounded(source, "f", requirement, (Bounds(minimum=-1, maximum=1),))
    assert report["status"] == "contract_domain_undefined"
    assert report["contract_domain"]["counterexample"] == (0,)
    assert report["candidates"] == []


def test_finite_contract_reports_truncated_domains_without_claiming_coverage():
    requirement = Requirement(function="f", return_expression="n * 2")
    report = experiment_bounded("int f(int n){return n+1;}", "f", requirement, (Bounds(minimum=1, maximum=33),))
    assert report["status"] == "contract_domain_limit"
    assert report["contract_domain"] == {"status": "too_large", "checked": 0, "size": 33}
    assert report["candidates"] == []


@pytest.mark.parametrize("loop", ("while(n<=-2)n+=1;", "for(n=n;n<=-2;n+=1){}"))
def test_solves_increasing_loop_from_exit_and_congruence(loop):
    source = f"int f(int n){{{loop}return n;}}"
    supplied = ((-11, -1), (-7, 3), (-5, 0), (0, 0))
    examples = Requirement(examples=tuple(Example((argument,), expected) for argument, expected in supplied))
    report = experiment_bounded(source, "f", examples)
    solved, = [candidate for candidate in report["candidates"]
               if len(candidate["edits"]) == 1 and candidate["edits"][0]["action"] == "loop_stride_constraint"]
    assert solved["edits"][0]["replacement"] == "5"
    vectors = tuple(Vector(arguments=(arg,), expected=result) for arg, result in (*supplied, (-24, 1)))
    assert MiniCOracle().verify(solved["source"], "f", vectors, ExecutionLimits()).status == Status.MATCHES_SUPPLIED_TESTS


def test_uses_the_last_active_cell_of_a_guarded_prefix():
    source = ("int f(int n){int a[5];"
              "for(int i=0;i<n;i++){a[i]=i*3+2;}"
              "if(n>0)return a[n];return -1;}")
    supplied = ((0, -1), (2, 5), (4, 11))
    examples = Requirement(examples=tuple(Example((argument,), expected) for argument, expected in supplied))
    report = experiment_bounded(source, "f", examples)
    solved, = [candidate for candidate in report["candidates"]
               if len(candidate["edits"]) == 1 and candidate["edits"][0]["action"] == "logical_last_active_index"]
    assert solved["edits"][0]["replacement"] == "(n - 1)"
    assert len([ref for ref in solved["edits"][0]["evidence"] if ref.startswith("cfg:")]) == 2
    vectors = tuple(Vector(arguments=(argument,), expected=expected) for argument, expected in (*supplied, (5, 14)))
    assert MiniCOracle().verify(solved["source"], "f", vectors, ExecutionLimits()).status == Status.MATCHES_SUPPLIED_TESTS
    unsupported = experiment_bounded(source.replace("if(n>0)return a[n];return -1;", "return a[n];"), "f", examples)
    assert all(edit["action"] != "logical_last_active_index"
               for candidate in unsupported["candidates"] for edit in candidate["edits"])
