import pytest

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_accumulator_repair import experiment_accumulator
from ai.intention_affine_returns import experiment_affine_contract, experiment_affine_returns, solve
from ai.intention_context import Example
from ai.specification import Bounds
from vm.behavioral_executor import MiniCOracle


@pytest.mark.parametrize(("engine", "source", "expected", "replacements"), [
    (experiment_affine_returns,
     "int f(int n){int out=n;if(n<0){out=n*2;}else{out=n*3;}out+=1;return out;}",
     lambda n: (5 * n if n < 0 else 7 * n) + 1, {("f", "(5)"), ("f", "(7)")}),
    (experiment_affine_returns,
     "int a(int x){return 2*x;} int b(int x){return x+3;} int f(int n){int y=a(n);y=b(y);return y;}",
     lambda n: 5 * n - 7, {("a", "(5)"), ("b", "(-7)")}),
    (experiment_accumulator,
     "int f(int n){int a=4;int b=2;for(int i=0;i<n;i++){b+=i*i+1;a+=b;}return a;}",
     lambda n: 4 + sum(2 + sum(i * i + 3 for i in range(k)) for k in range(1, n + 1)),
     {("f", "(3)")}),
    (experiment_accumulator,
     "int f(int n){int a=4;int b=2;for(int i=n;i>0;i--){b+=i*i+1;a+=b;}return a;}",
     lambda n: 4 + sum(2 + sum(i * i + 3 for i in range(k, n + 1)) for k in range(1, n + 1)),
     {("f", "(3)")}),
])
def test_relational_repair_passes_independent_inputs(engine, source, expected, replacements):
    supplied = tuple(Example((n,), expected(n)) for n in (-4, -1, 0, 2, 4, 6))
    report = engine(source, "f", supplied)
    candidate, = report["candidates"]
    assert {(edit["function"], edit["replacement"]) for edit in candidate["edits"]} == replacements
    assert report["decision"] == "ABSTAIN"
    held = tuple(Vector(arguments=(n,), expected=expected(n)) for n in (-7, -2, 1, 3, 5, 8))
    assert MiniCOracle().verify(candidate["source"], "f", held, ExecutionLimits()).status == Status.MATCHES_SUPPLIED_TESTS


@pytest.mark.parametrize(("source", "expected"), [
    ("int f(int n){int pivot=2;if(n<pivot)return 1;return 0;}", lambda n: int(n < 4)),
    ("int h(int n){return n-1;} int f(int n){return h(n)+h(n+1);}", lambda n: 2*n+3),
    ("int h(int n){return h(n);} int f(int n){return h(n)+5;}", lambda n: n + 1),
])
def test_relational_repair_abstains_when_control_or_edit_site_is_ambiguous(source, expected):
    examples = tuple(Example((n,), expected(n)) for n in (0, 1, 2, 3, 4, 5))
    assert not experiment_affine_returns(source, "f", examples)["candidates"]


def test_finite_precondition_and_postcondition_constrain_repair():
    source = "int f(int n){if(n<0)return 99;return n*2+1;}"
    domain = (Bounds(minimum=-3, maximum=5),)
    report = experiment_affine_contract(source, "f", domain, "4*n+1", precondition="n>=0")
    candidate, = report["candidates"]
    assert report["contract_inputs"] == 6
    assert len(candidate["edits"]) == 1
    assert candidate["edits"][0]["replacement"] == "(4)"
    oracle = MiniCOracle()
    held = tuple(Vector(arguments=(n,), expected=4*n+1 if n>=0 else 99) for n in (-8, -1, 6, 8))
    assert oracle.verify(candidate["source"], "f", held, ExecutionLimits()).status == Status.MATCHES_SUPPLIED_TESTS
    agreed = experiment_affine_contract(candidate["source"], "f", domain, "4*n+1", precondition="n>=0")
    assert agreed["status"] == "constraints_already_agree" and not agreed["candidates"]


@pytest.mark.parametrize(("condition", "postcondition", "examples", "status"), [
    ("n<0", "4*n+1", (Example((2,), 9),), "contract_conflicts_with_examples"),
    ("n>=0", "4*n+1", (Example((2,), 8),), "contract_conflicts_with_examples"),
    ("n>=0", "1/n", (), "invalid_contract"),
    ("n<0", "1/n", (), "no_compatible_edit"),
    ("n==0", "4*n+1", (), "insufficient_contract_inputs"),
    ("n", "4*n+1", (), "invalid_contract"),
])
def test_contract_rejects_conflicting_invalid_or_underdetermined_requirements(condition, postcondition, examples, status):
    report = experiment_affine_contract("int f(int n){return n*2+1;}", "f", (Bounds(minimum=-3, maximum=4),),
                                        postcondition, precondition=condition, examples=examples)
    assert report["status"] == status
    assert not report["candidates"]


@pytest.mark.parametrize(("rows", "expected"), [
    ([((-2,), 6), ((3,), -9)], (-3,)),
    ([((0, 1), -3), ((1, 0), 2), ((-2, 1), -7)], (2, -3)),
    ([((2,), 3), ((4,), 6)], None),
    ([((1, -1), 1), ((2, -2), 2)], None),
    ([((1, 1), 2), ((1, -1), 0), ((2, 0), 5)], None),
])
def test_exact_integer_solver_rejects_fractional_dependent_and_conflicting_systems(rows, expected):
    assert solve(rows) == expected
