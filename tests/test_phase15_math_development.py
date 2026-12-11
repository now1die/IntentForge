import pytest

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_context import Example
from ai.intention_math_development import OPERAND, RETURN, experiment_mathematical
from ai.specification import Bounds
from vm.behavioral_executor import MiniCOracle


@pytest.mark.parametrize(("code", "expected", "operator"), [
    ("int f(int a,int b){int sum=a+b;return sum*sum;}", lambda a,b: b*(a+b), OPERAND),
    ("int f(int a,int b){if(b<0)return a+1;return a*3+5;}", lambda a,b: a*3+5, RETURN),
    ("int h(int a,int b){int sum=a+b;return sum*sum;} int f(int a,int b){return h(a,b)+1;}",
     lambda a,b: b*(a+b)+1, OPERAND),
])
def test_reusable_structural_repairs_are_checked_on_disjoint_inputs(code, expected, operator):
    examples = tuple(Example(args, expected(*args)) for args in ((-3,-2), (1,-2), (0,1), (3,1), (2,3), (-2,4)))
    report = experiment_mathematical(code, "f", examples)
    candidate = report["candidates"][0]
    assert candidate["edits"][0]["action"] == operator
    assert report["decision"] == "ABSTAIN"
    held = tuple(Vector(arguments=args, expected=expected(*args)) for args in ((-4,3), (2,-3), (3,-1), (5,7)))
    assert MiniCOracle().verify(candidate["source"], "f", held, ExecutionLimits()).status == Status.MATCHES_SUPPLIED_TESTS


def test_code_only_exposes_lexical_evidence_and_abstains():
    source = "int f(int n,int k){int y=n*k;return y*y;}"
    report = experiment_mathematical(source, "f")
    assert report["status"] == "insufficient_examples"
    assert report["decision"] == "ABSTAIN" and not report["candidates"] and not report["probes"]
    hypotheses = [row for row in report["hypotheses"] if row["operator"] == OPERAND]
    assert hypotheses
    assert all(row["missing"] == ["expected_outputs"] and row["validation"] == "untested" for row in hypotheses)
    assert all(sum(ref.startswith("binding:") for ref in row["evidence"]) == 2 for row in hypotheses)


def test_shadowing_blocks_return_donor_and_existing_correct_program_abstains():
    source = "int f(int n,int k){if(k<0){int n=4;return n*2;}return n*3;}"
    report = experiment_mathematical(source, "f")
    assert not any(row["operator"] == RETURN for row in report["hypotheses"])
    examples = tuple(Example(args, 8 if args[1]<0 else args[0]*3)
                     for args in ((1,-1), (2,-2), (3,2), (4,2)))
    assert experiment_mathematical(source, "f", examples)["status"] == "constraints_already_agree"


def test_different_reaching_definitions_block_return_transfer():
    source = "int f(int n,int k){if(k>0){n+=1;return n*2;}return n*3;}"
    assert not any(row["operator"] == RETURN for row in experiment_mathematical(source, "f")["hypotheses"])


def test_conflicting_candidates_remain_review_only_and_show_separating_probe():
    source = "int f(int a,int b){int p=a+b;return p*p;}"
    report = experiment_mathematical(source, "f", tuple(Example((a,b), 0) for a,b in ((-1,0),(0,1))))
    assert report["status"] == "multiple" and report["decision"] == "ABSTAIN"
    assert report["probes"]
    assert len(set(report["probes"][0]["static_predictions"].values())) > 1


def test_shared_repair_can_use_finite_contract_and_adjacent_boolean_guards():
    source = "int f(int a,int b){int p=a+b;return p*p;}"
    report = experiment_mathematical(source, "f", bounds=(Bounds(minimum=-1, maximum=2),)*2,
                                     precondition="a>=0", return_expression="b*(a+b)")
    assert report["contract_inputs"] == 12 and report["candidates"][0]["edits"][0]["action"] == OPERAND
    predicate = "bool g(int n){if(n<0)return false;return true;}"
    values = tuple(Example((n,), n>=2) for n in (-2,0,1,2,3))
    assert experiment_mathematical(predicate, None, values)["candidates"][0]["edits"][0]["replacement"] == "2"


def test_rejected_candidate_stops_after_first_typed_disagreement(monkeypatch):
    from ai import intention_math_development as development

    calls = []

    def projection(model, entry, vectors, *, strict):
        calls.extend(vectors)
        return [True if args == (2,) else value for args in vectors for value in args]

    monkeypatch.setattr(development, "bounded_values", projection)
    observed = development.checked_candidate_values(None, "f", {(1,): 1, (2,): 1, (3,): 3}, strict=True)
    assert observed == [1, True]
    assert calls == [(1,), (2,)]
    calls.clear()
    assert development.checked_candidate_values(None, "f", {(1,): 1, (3,): 3}, strict=True) == [1, 3]
    assert calls == [(1,), (3,)]
