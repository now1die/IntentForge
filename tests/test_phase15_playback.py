import pytest

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_context import build_context
from analysis_evidence.control_flow import build_graph
from analysis_evidence.identity import edge_identity
from vm.behavioral_executor import MiniCOracle


def run(source, args=(), expected=0, **limits):
    return MiniCOracle(trace=True, playback=True).verify(source, "f", (Vector(arguments=args, expected=expected),),
                                          ExecutionLimits(**limits))


def test_same_line_control_transitions_are_grounded_in_the_cfg():
    source = "int f(){int t=0; for(int i=0;i<5;i++){if(i==1)continue; if(i==3)break; t+=i;} return t;}"
    result = run(source, expected=2)
    assert result.status == Status.MATCHES_SUPPLIED_TESTS
    context = build_context(source)
    function = context.parsed.ast.functions[0]
    ordinal = next(row.node_id for row in context.nodes if row.node is function)
    graph = build_graph(function)
    expected = {edge_identity(ordinal, e.source, e.target, e.kind) for e in graph.edges}
    events = result.execution.playback.events
    visited = {row.edge for row in events if row.edge}
    assert visited <= expected
    assert {"back", "true", "false", "break", "continue", "return"} <= {row.split(":")[-1] for row in visited}
    assert len({row.block for row in events if row.block}) > 5
    assert result.execution.playback == run(source, expected=2).execution.playback


def test_recursive_frames_use_separate_instances_of_the_same_binding():
    result = run("int base=1; int f(int n){int m=n; if(m<=0)return base; return m*f(m-1);}", (2,), 2)
    assert result.status == Status.MATCHES_SUPPLIED_TESTS
    events = result.execution.playback.events
    enters = [row.frame for row in events if row.kind == "enter"]
    assert [row.arguments for row in enters] == [(2,), (1,), (0,)]
    assert [row.parent for row in enters] == [None, enters[0].id, enters[1].id]
    values = [c for row in events for c in row.changes if c.name == "n" and c.operation == "declare"]
    assert len({row.binding for row in values}) == 1
    assert len({row.instance for row in values}) == 3
    assert [row.storage for row in values] == ["parameter"] * 3
    declarations = [c for row in events for c in row.changes if c.operation == "declare"]
    assert {c.storage for c in declarations if c.name == "m"} == {"local"}
    assert [(c.storage, c.frame) for c in declarations if c.name == "base"] == [("global", None)]
    assert [row.outcome for row in events if row.kind == "return"] == [1, 1, 2]


def test_array_state_fault_and_short_circuit_are_observed():
    result = run("int f(){int a[3]; a[0]=2; if(false && a[2]>0)return 1; int x=a[0]; return a[3]+x;}")
    assert result.execution.issue.code == "ARRAY_BOUNDS"
    events = result.execution.playback.events
    data = [c for row in events for c in row.changes if c.name == "a"]
    assert [(row.operation, row.index) for row in data[:3]] == [("declare", None), ("write", 0), ("read", 0)]
    assert data[0].length == 3 and data[0].value is None
    assert all(row.storage == "local" for row in data)
    assert data[1].value == 2 == data[2].value
    fault, = [row for row in events if row.kind == "fault"]
    assert fault.detail == "ARRAY_BOUNDS" and fault.frame.function == "f"
    skipped, = [row for row in events if row.detail == "Short circuit"]
    assert skipped.mapping == "source" and skipped.edge is None and skipped.outcome is False


def test_worker_trace_cap_does_not_change_behavior():
    source = "int f(){int i=0; while(i<150){i++;} return i;}"
    result = run(source, expected=150)
    assert result.status == Status.MATCHES_SUPPLIED_TESTS
    assert result.execution.playback.truncated
    assert len(result.execution.playback.events) <= 150
    assert len(result.execution.playback.model_dump_json().encode()) < 33_000


@pytest.mark.parametrize(("source", "limits", "code"), [
    ("int f(){return 3/0;}", {}, "DIVISION_BY_ZERO"),
    ("int f(){return 2147483647+1;}", {}, "INTEGER_OVERFLOW"),
    ("int f(){int a[2]; return a[0];}", {}, "UNINITIALIZED_VALUE"),
    ("int f(){while(true){}}", {"steps": 8}, "STEP_LIMIT"),
    ("int f(){return f();}", {"call_depth": 3}, "CALL_DEPTH"),
])
def test_faults_link_to_actual_source_and_frame(source, limits, code):
    result = run(source, **limits)
    issue = result.execution.issue
    assert issue.code == code
    event, = [row for row in result.execution.playback.events if row.kind == "fault"]
    assert event.detail == issue.code and event.span == issue.span
    assert event.frame.function == "f"


@pytest.mark.parametrize("source", ["int f(){int i=0; do{i++;}while(i<2);return i;}", "int f(){float f=0.0;return 0;}"])
def test_unsupported_domains_do_not_forge_playback(source):
    result = run(source)
    assert result.status == Status.EXECUTION_UNSUPPORTED
    assert result.execution.playback is None


def test_playback_source_revision_cannot_be_rebound():
    from pydantic import ValidationError
    from ai.behavior_oracle import BehaviorResult

    result = run("int f(){return 4;}", expected=4)
    payload = result.model_dump()
    payload["execution"]["playback"]["source"]["revision"] = "0" * 64
    with pytest.raises(ValidationError, match="another source revision"):
        BehaviorResult.model_validate(payload)


def test_legacy_trace_shape_stays_identical_without_playback_opt_in():
    result = MiniCOracle(trace=True).verify("int f(){return 4;}", "f",
                                           (Vector(arguments=(), expected=4),), ExecutionLimits())
    assert result.execution.trace
    assert "playback" not in result.execution.model_dump()
