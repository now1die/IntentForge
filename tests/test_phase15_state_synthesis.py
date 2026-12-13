import pytest

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_context import Example
from ai.intention_math_development import experiment_mathematical
from ai.specification import Bounds
from vm.behavioral_executor import MiniCOracle


@pytest.mark.parametrize(("source", "supplied", "held", "expected", "where"), [
    ("int f(int a,int b){int d=a-b;if(a<0)d+=2;return d*2;}",
     ((1,1),(2,2),(-1,1),(3,1),(-2,2),(1,0)), ((4,4),(-3,-1),(-4,2),(5,1)),
     lambda a,b: 2*(a-b+2*(a<0)) or 1, "f"),
    ("int f(int n,int start){int x=start;for(int i=0;i<n;i++){x+=2;}return x;}",
     ((1,-2),(2,-4),(0,0),(1,0),(0,2),(3,-3)), ((3,-6),(4,-6),(5,0)),
     lambda n,start: start+2*n or 1, "f"),
    ("int h(int x,int y){int s=x+y;return 2*s;} int f(int x,int y){return h(x,y)+2;}",
     ((1,-1),(3,-3),(-2,2),(2,3),(2,0),(-3,1)), ((-5,5),(1,4),(-3,-2)),
     lambda x,y: (2*(x+y) or 1)+2, "h"),
])
def test_return_guards_use_checked_live_local_state(source, supplied, held, expected, where):
    examples = tuple(Example(args, expected(*args)) for args in supplied)
    report = experiment_mathematical(source, "f", examples)
    candidate = report["candidates"][0]
    assert report["decision"] == "ABSTAIN"
    assert candidate["edits"][0]["function"] == where
    assert candidate["edits"][0]["action"] == "inferred_return_alternative"
    vectors = tuple(Vector(arguments=args, expected=expected(*args)) for args in held)
    assert MiniCOracle().verify(candidate["source"], "f", vectors, ExecutionLimits()).status == Status.MATCHES_SUPPLIED_TESTS


def test_boundary_and_return_change_are_one_review_only_candidate():
    source = "int f(int n){if(n<=0)return 0;return n+2;}"
    expected = lambda n: max(0,n+1)
    labels = tuple(Example((n,), expected(n)) for n in (-2,-1,0,1,2,5))
    report = experiment_mathematical(source, "f", labels)
    candidate = report["candidates"][0]
    assert report["decision"] == "ABSTAIN"
    assert {edit["action"] for edit in candidate["edits"]} == {"coordinated_boundary", "coordinated_return"}
    vectors = tuple(Vector(arguments=(n,), expected=expected(n)) for n in (-8,3,7))
    assert MiniCOracle().verify(candidate["source"], "f", vectors, ExecutionLimits()).status == Status.MATCHES_SUPPLIED_TESTS


def test_three_parameter_contract_checks_forwarded_helper_under_its_path_guard():
    source = """int h(int n,int d){return n/d+1;}
int f(int n,int d,int offset){if(d<=0)return 0;return h(n+offset,d);}"""
    report = experiment_mathematical(
        source, "f", bounds=(Bounds(minimum=0,maximum=5), Bounds(minimum=0,maximum=2), Bounds(minimum=1,maximum=2)),
        precondition="d==2", return_expression="(n+offset+1)/d",
    )
    # The product is 36, above the explicit bound even before filtering.
    assert report["status"] == "unsupported_contract_domain"
    report = experiment_mathematical(
        source, "f", bounds=(Bounds(minimum=0,maximum=4), Bounds(minimum=0,maximum=2), Bounds(minimum=1,maximum=2)),
        precondition="d==2", return_expression="(n+offset+1)/d",
    )
    assert report["contract_inputs"] == 10
    assert report["decision"] == "ABSTAIN"
    assert any(edit["function"] == "h" for candidate in report["candidates"] for edit in candidate["edits"])
    assert all(example["arguments"][1] == 2 for example in report["vectors"])
