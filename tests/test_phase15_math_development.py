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


@pytest.mark.parametrize(("source", "expected", "supplied", "held", "action"), [
    ("int f(int n,int d){return n/d;}", lambda n,d: n//d if d else 0,
     ((2,0),(5,0),(2,1),(7,2)), ((7,0),(9,2),(1,2)), "inferred_return_alternative"),
    ("int f(int a,int b){return a;}", max,
     ((1,3),(3,1),(2,2),(4,2),(2,5)), ((8,9),(9,1),(-5,-1)), "inferred_return_alternative"),
    ("int f(int a,int b){int unused=a*b;return a+a;}", lambda a,b:a*b,
     ((1,3),(3,1),(2,2),(4,5),(-2,5)), ((8,9),(9,1),(-5,-1)), "reaching_expression_substitution"),
    ("int f(int n,int d){return n/d+1;}", lambda n,d:max(1,(n+d-1)//d),
     ((0,3),(4,2),(5,3),(18,6),(27,8),(30,10)), ((0,2),(32,8),(31,7)), "inferred_return_alternative"),
])
def test_new_structure_is_review_only_and_recovers_disjoint_holdouts(source, expected, supplied, held, action):
    labels = tuple(Example(args, expected(*args)) for args in supplied)
    report = experiment_mathematical(source, "f", labels)
    assert report["decision"] == "ABSTAIN"
    candidate = report["candidates"][0]
    assert candidate["edits"][0]["action"] == action
    assert candidate["validation"] == "compiler_valid_and_static_agreement"
    vectors = tuple(Vector(arguments=args, expected=expected(*args)) for args in held)
    assert MiniCOracle().verify(candidate["source"], "f", vectors, ExecutionLimits()).status == Status.MATCHES_SUPPLIED_TESTS
    restored = experiment_mathematical(candidate["source"], "f", labels)
    assert restored["status"] == "constraints_already_agree"
    assert not restored["candidates"]


def test_synthesized_boundaries_surface_ambiguity_with_checked_probes():
    source = "int f(int n,int d){return n/d+1;}"
    labels = tuple(Example((n, d), max(1,(n+d-1)//d)) for n,d in ((0,3),(4,2),(5,3),(18,6),(27,8),(30,10)))
    report = experiment_mathematical(source, "f", labels)
    assert report["status"] == "multiple" and report["decision"] == "ABSTAIN"
    assert report["probes"]
    assert any(len(set(probe["static_predictions"].values())) > 1 for probe in report["probes"])
    assert not experiment_mathematical(source, "f")["candidates"]


def test_new_guard_uses_declared_precondition_and_complete_finite_contract():
    source = "int f(int n,int d){return n/d+1;}"
    report = experiment_mathematical(source, "f", bounds=(Bounds(minimum=0, maximum=3), Bounds(minimum=0, maximum=3)),
                                     precondition="d==2", return_expression="(n+1)/d")
    assert report["contract_inputs"] == 4
    assert report["decision"] == "ABSTAIN"
    assert any(candidate["edits"][0]["action"] == "inferred_return_alternative" for candidate in report["candidates"])


def test_reaching_integer_can_replace_relational_operand():
    source = "int f(int a,int b,int c){if(a<b)return 1;return 0;}"
    rows = ((0,2,-1), (2,0,1), (2,0,3), (-1,2,-2), (1,2,1))
    labels = tuple(Example(args, int(args[0] < args[2])) for args in rows)
    report = experiment_mathematical(source, "f", labels)
    assert any(candidate["edits"][0]["action"] == OPERAND and "a<c" in candidate["source"]
               for candidate in report["candidates"])
    assert report["decision"] == "ABSTAIN"
