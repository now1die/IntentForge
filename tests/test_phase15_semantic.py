import pytest
from fastapi.testclient import TestClient

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_context import Example
from ai.intention_phase15_semantic import MAX_TRIALS, PROFILE, experiment_semantic, search
from backend.app.main import app
from vm.behavioral_executor import MiniCOracle


@pytest.mark.parametrize("source,cases,extra,operator", [
    ("int f(int n){int a[4];a[0]=7;return a[1];}", [((1,), 7), ((2,), 7)], ((9,), 7),
     "initialized_array_cell"),
    ("int f(int n){int s=0;for(int i=0;i<n;i++){s-=i;}return s;}", [((3,), 3), ((4,), 6)], ((7,), 21),
     "accumulator_update"),
    ("int f(int n){int s=0;for(int i=0;i<=n;i++){s+=i;}return s;}", [((3,), 3), ((4,), 6)], ((5,), 10),
     "loop_boundary"),
    ("int f(int n){if(n<0)return 1;return 2;}", [((-1,), 1), ((0,), 1), ((2,), 2)], ((13,), 2),
     "branch_condition"),
    ("int h(int x,int y){return x-y;}int f(int a,int b){return h(b,a);}", [((3, 2), 1), ((4, 2), 2)],
     ((-4, 9), -13), "argument_order"),
    ("int f(int n,int a){if(n<=0)return a;return f(n+1,a);}", [((3, 2), 2), ((4, 5), 5)],
     ((5, 42), 42), "recursive_progress"),
])
def test_reuses_semantic_evidence_to_generate_and_check_repairs(source, cases, extra, operator):
    report = experiment_semantic(source, "f", tuple(Example(*case) for case in cases))
    assert report["profile"] == PROFILE and report["trials"] <= MAX_TRIALS
    assert report["decision"] == "ABSTAIN"
    candidate = next(row for row in report["candidates"] if [edit["action"] for edit in row["edits"]] == [operator])
    assert candidate["edits"][0]["evidence"][0].startswith("cfg:")
    assert candidate["validation"] == "compiler_valid_and_static_agreement"
    vectors = tuple(Vector(arguments=args, expected=want) for args, want in [*cases, extra])
    result = MiniCOracle().verify(candidate["source"], "f", vectors, ExecutionLimits())
    assert result.status == Status.MATCHES_SUPPLIED_TESTS


def test_rejects_partial_bundle_and_preserves_code_only_uncertainty():
    source = "int f(int n){int s=1;for(int i=0;i<=n;i++){s+=2;}return s;}"
    cases = (Example((3,), 6), Example((4,), 8))
    assert not experiment_semantic(source, "f", cases, pairs=False)["candidates"]
    assert any(len(row["edits"]) == 2 for row in experiment_semantic(source, "f", cases)["candidates"])
    code_only = experiment_semantic(source, "f", ())
    assert code_only["hypotheses"] and not code_only["candidates"]
    assert all(row["validation"] == "untested" and row["missing"] == ["expected_outputs"]
               for row in code_only["hypotheses"])


def test_experimental_endpoint_preserves_default_decision_and_fails_closed_on_conflicting_modes():
    client = TestClient(app)
    endpoint = "/v1/intention-analysis"
    payload = {"engine_version": 13, "mode": "code_only", "code": "int f(int n){if(n<0)return 1;return 2;}"}
    default = client.post(endpoint, json=payload).json()
    opt_in = client.post(endpoint, json={**payload, "include_experiment": True, "experiment_profile": PROFILE})
    assert opt_in.status_code == 200
    extra = opt_in.json()
    assert extra.pop("experiment")["decision"] == "ABSTAIN"
    assert extra == default
    explicit = client.post(endpoint, json={**payload, "mode": "explicit", "include_experiment": True,
                           "experiment_profile": PROFILE, "requirement": {"function": "f", "return_expression": "2"}})
    assert explicit.status_code == 200
    assert explicit.json()["experiment"]["status"] == "unsupported_experimental_requirement"


def test_analysis_does_not_change_a_matching_program_or_admit_global_state():
    cases = (Example((1,), 1), Example((2,), 2))
    matching = experiment_semantic("int f(int n){return n;}", "f", cases)
    assert matching["status"] == "constraints_already_agree" and not matching["candidates"]
    unsupported = experiment_semantic("int g; int f(int n){g=n;return g;}", "f", cases)
    assert unsupported["status"] == "unsupported_domain" and not unsupported["candidates"]



def test_checked_original_agreement_skips_candidate_generation():
    def unexpected_augmentation(*_):
        pytest.fail("Matching inputs must not generate candidate edits")

    report = search("int f(int n){return n+2;}", "f",
                    (Example((1,), 3), Example((-1,), 1)), augment=unexpected_augmentation)
    assert report["status"] == "constraints_already_agree"
    assert report["trials"] == 0
    assert report["candidates"] == report["hypotheses"] == []
