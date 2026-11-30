from fastapi.testclient import TestClient

from ai.behavior_oracle import ExecutionLimits, Vector
from analysis_evidence.program import inspect
from backend.app.main import app
from vm.behavioral_executor import MiniCOracle


def test_lexical_bindings_and_branch_join_reaching_definitions():
    source = "int f(int n){ int x=0; if(n>0){int x=2; n+=x;} else {x=3;} return x; }"
    evidence = inspect(source)
    assert evidence.status == "AVAILABLE"
    assert evidence == inspect(source)
    bindings = [binding for binding in evidence.bindings if binding.name == "x"]
    assert len(bindings) == 2
    outer, inner = bindings
    assert outer.id != inner.id and outer.scope != inner.scope
    assert set(outer.references).isdisjoint(inner.references)
    function, = evidence.functions
    returning, = [block.id for block in function.blocks if block.kind == "return"]
    reached = [row for row in function.dependencies if row.use == returning]
    assert {row.binding for row in reached} == {outer.id}
    assert len(reached) == 2
    assert all(row.modality == "may" for row in reached)


def test_call_parameters_global_effects_and_recursion():
    source = "int g; int f(int n){ if(n<=0)return g; g=n; return f(n-1); }"
    evidence = inspect(source)
    function, = evidence.functions
    call, = function.call_sites
    assert function.recursion == "DIRECT"
    assert call.target == "f" and call.feeds_return
    assert call.arguments[0].parameter == "n"
    key, = [binding.id for binding in evidence.bindings if binding.name == "g"]
    assert key in function.global_reads and key in function.global_writes
    assert any(block.assumptions for block in function.blocks)


def test_analysis_and_worker_share_the_same_graph_identities():
    source = "int f(){ int a[2]; a[1]=4; return a[1]; }"
    evidence = inspect(source)
    result = MiniCOracle(trace=True, playback=True).verify(source, "f", (Vector(arguments=(), expected=4),), ExecutionLimits())
    trace = result.execution.playback
    assert trace.source == evidence.source
    function, = evidence.functions
    assert {row.block for row in trace.events if row.block} <= {block.id for block in function.blocks}
    assert {row.edge for row in trace.events if row.edge} <= {edge.id for edge in function.edges}
    array, = [row for row in evidence.bindings if row.name == "a"]
    assert array.extent == 2
    assert all(change.binding == array.id for row in trace.events for change in row.changes)


def test_program_endpoint_is_admitted_only_for_bounded_minic_source():
    client = TestClient(app)
    path = "/v1/program-evidence"
    assert client.post(path, json={"language": "c", "code": "int f(){}"}).status_code == 422
    assert client.post(path, json={"language": "mini-c", "code": "x" * 24_001}).status_code == 422
    assert client.post(path, content="x" * 2_000_000).status_code == 413
    response = client.post(path, json={"language": "mini-c", "code": "int f(){return 0;}"})
    assert response.status_code == 200 and response.json()["schema_version"] == 1
