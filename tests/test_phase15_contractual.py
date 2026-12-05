import pytest
from fastapi.testclient import TestClient

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_context import Example, Requirement
from ai.intention_phase15_contractual import PROFILE, experiment_contractual
from ai.specification import Bounds
from backend.app.main import app
from vm.behavioral_executor import MiniCOracle


@pytest.mark.parametrize(("source", "cases", "held", "action"), [
    ("bool check(int x,int y){return x==y;}",
     (((1, 2), True), ((2, 2), False), ((3, 2), False)), ((-4, -1), True), "comparison_operator"),
    ("int f(int x,int y){int delta=x-y;int sum=x+y;return delta;}",
     (((2, 3), 5), ((7, 1), 8)), ((-1, 4), 3), "return_dependency"),
    ("int f(int n){if(n<=0)return n;return f(n-1);}",
     (((3,), -1), ((4,), 0)), ((9,), -1), "recursive_stride"),
    ("bool f(int n){return n>4 || n<9;}",
     (((2,), False), ((6,), True), ((10,), False)), ((8,), True), "comparison_operator"),
])
def test_checked_typed_synthesis_on_authored_cases(source, cases, held, action):
    report = experiment_contractual(source, None, Requirement(examples=tuple(Example(*row) for row in cases)))
    assert report["decision"] == "ABSTAIN"
    candidate = next(row for row in report["candidates"] if row["edits"][0]["action"] == action)
    assert candidate["edits"][0]["evidence"][0].startswith("cfg:")
    oracle = MiniCOracle()
    checks = tuple(Vector(arguments=args, expected=value) for args, value in (*cases, held))
    assert oracle.verify(candidate["source"], report["entry"], checks, ExecutionLimits()).status == Status.MATCHES_SUPPLIED_TESTS


@pytest.mark.parametrize(("source", "requirement", "action", "origin"), [
    ("int f(int x,int y){return x-y;}", Requirement(return_expression="x+y"), "return_contract", "explicit_expression"),
    ("int f(int x,int y){return x-y;}", Requirement(description="Return the sum of x and y."), "return_contract",
     "interpreted_description"),
    ("int f(int x){if(x<9)return 1;return 0;}", Requirement(condition="x >= 9"), "condition_contract",
     "explicit_expression"),
])
def test_contracts_preserve_origin_without_claiming_behavioral_verification(source, requirement, action, origin):
    report = experiment_contractual(source, None, requirement)
    assert report["status"] == "compatible_contract"
    candidate, = report["candidates"]
    edit, = candidate["edits"]
    assert edit["action"] == action and edit["requirement_origin"] == origin
    assert candidate["validation"] == "compiler_valid_and_static_contract_structure"
    assert report["decision"] == "ABSTAIN" and not report["vectors"]


def test_contract_conflicts_ambiguity_and_unresolved_descriptions_abstain():
    source = "int f(int x){if(x<0)return 1;return x;}"
    cases = [
        (Requirement(return_expression="x + 1"), "unresolved_contract"),
        (Requirement(description="calculate a good answer"), "unresolved_contract"),
        (Requirement(return_expression="x+1", return_ordinal=2, examples=(Example((5,), 5),)),
         "contract_conflicts_with_examples"),
        (Requirement(return_expression="x", return_ordinal=2, examples=(Example((5,), 6),)),
         "contract_conflicts_with_examples"),
    ]
    for requirement, status in cases:
        report = experiment_contractual(source, None, requirement)
        assert report["status"] == status and not report["candidates"]


def test_partial_vectors_and_bounds_are_identity_bound_and_unlabelled():
    source = "int f(int n){return n+1;}"
    bound = (Bounds(minimum=50, maximum=54),)
    report = experiment_contractual(source, "f", bounds=bound, partial=((51,),))
    assert report["partial_observations"] == [{"arguments": (51,), "original_static_prediction": 52}]
    assert report["specification"]["trusted_examples"] == 0 and not report["candidates"] and "vectors" not in report
    changed = experiment_contractual(source, "f", bounds=bound, partial=((54,),))
    assert changed["analysis"] != report["analysis"]
    invalid = experiment_contractual(source, "f", bounds=bound, partial=((11,),))
    assert invalid["status"] == "invalid_contract" and not invalid["candidates"]


def test_opt_in_is_additive_to_the_default_api():
    client = TestClient(app)
    path = "/v1/intention-analysis"
    request = {"code": "int f(int n){return n;}", "engine_version": 13, "mode": "explicit",
               "requirement": {"function": "f", "return_expression": "n+1"}}
    shipped = client.post(path, json=request)
    assert shipped.status_code == 200
    response = client.post(path, json=request | {"include_experiment": True, "experiment_profile": PROFILE})
    assert response.status_code == 200
    report = response.json()
    assert report.pop("experiment")["status"] == "compatible_contract"
    assert report == shipped.json()
