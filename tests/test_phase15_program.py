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


def test_declaration_name_ranges_use_tokens_even_with_comments_and_grouped_declarations():
    source = """int /* misleading inc */ inc(int n) {return n + 1;}
    int f(int n) {
        int /* x */ x=0, y=inc(n);
        if (n>0) {int x=2; y+=inc(x);}
        return x+y;
    }"""
    encoded = source.encode()
    report = inspect(source)
    bindings = {binding.id: binding for binding in report.bindings}
    for binding in bindings.values():
        assert binding.name_span is not None
        start, end = binding.name_span.start, binding.name_span.end
        assert encoded[start.byte_offset:end.byte_offset].decode() == binding.name
        assert binding.declaration.start.byte_offset <= start.byte_offset < end.byte_offset
    helper = next(binding for binding in bindings.values() if binding.name == "inc")
    assert helper.name_span.start.byte_offset == source.index("inc(int n)")
    assert len(helper.references) == 2
    inner, outer = sorted((binding for binding in bindings.values() if binding.name == "x"), key=lambda row: row.scope, reverse=True)
    assert inner.name_span.start.line == 4 and outer.name_span.start.line == 3
    assert set(inner.references).isdisjoint(outer.references)


def test_call_parameters_global_effects_and_recursion():
    source = "int g; int f(int n){ if(n<=0)return g; g=n; return f(n-1); }"
    evidence = inspect(source)
    function, = evidence.functions
    call, = function.call_sites
    assert function.recursion == "DIRECT"
    assert call.target == "f" and call.feeds_return
    assert call.arguments[0].parameter == "n"
    span = call.arguments[0].span
    assert source.encode()[span.start.byte_offset:span.end.byte_offset] == b"n-1"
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


def test_array_initialization_uses_lexical_storage_and_intersects_at_branch_joins():
    source = """
    int f(int n) {
        int a[4];
        a[0] = 2;
        if (n > 0) {
            int a[2];
            a[1] = 8;
            n += a[1];
        } else {
            a[1] = 3;
        }
        a[3] = 9;
        return a[0] + a[3];
    }
    """
    evidence = inspect(source)
    outer, inner = [binding for binding in evidence.bindings if binding.name == "a"]
    function, = evidence.functions
    returning, = [block for block in function.blocks if block.kind == "return"]
    entered, = returning.array_state
    assert entered.binding == outer.id
    assert entered.capacity == 4 and entered.initialized_prefix == 1
    assert entered.definitely_initialized == [0, 3]
    assert entered.possibly_initialized == [0, 1, 3]
    assert any(cell.binding == inner.id and cell.definitely_initialized == [1]
               for block in function.blocks for cell in block.array_state)


def test_array_prefix_does_not_assume_a_loop_runs_and_ignores_large_arrays():
    source = """
    int f(int n) {
        int a[4]; int big[34];
        if (n < 0) return 0;
        for (int i=0; i<n; i++) a[i] = 1;
        return a[0] + big[0];
    }
    """
    evidence = inspect(source)
    function, = evidence.functions
    exit_state, = [block for block in function.blocks if block.kind == "return" and block.array_state]
    entered, = exit_state.array_state
    assert entered.capacity == 4 and entered.initialized_prefix == 0
    assert entered.definitely_initialized == []
    assert entered.possibly_initialized == [0, 1, 2, 3]


def test_reports_recursive_component_without_including_reaching_callers():
    source = """
    int g;
    int even(int n) { if (n <= 0) return g; return odd(n-1); }
    int odd(int n) { if (n <= 0) return 0; return even(n-1); }
    int entry(int n) { return even(n); }
    """
    evidence = inspect(source)
    functions = {function.name: function for function in evidence.functions}
    assert functions["even"].recursive_component == ["even", "odd"]
    assert functions["odd"].recursive_component == ["even", "odd"]
    assert functions["entry"].recursive_component == []
    key, = [binding.id for binding in evidence.bindings if binding.name == "g"]
    assert key in functions["entry"].global_reads
    assert not functions["entry"].effects_unknown


def test_inductive_loop_evidence_is_scoped_and_checks_the_full_integer_range():
    report = inspect("int f(int n){while(-2>=n){n+=5;}return n;}")
    function, = report.functions
    invariant, = function.loop_invariants
    parameter, = [binding for binding in report.bindings if binding.kind == "parameter"]
    assert invariant.binding == parameter.id
    assert invariant.header == next(block.id for block in function.blocks if block.kind == "loop_header")
    assert invariant.exit_relation == ">="
    assert invariant.step == 5 and invariant.ordinary_exit_interval == (-1, 3)
    assert invariant.maximum_latches == 429496730

    for source in (
        "int f(int n){while(n<=2147483646){n+=2;}return n;}",
        "int g;int f(){while(g>0){g-=1;}return g;}",
        "int f(int n){while(n>0){if(n==3)break;n-=1;}return n;}",
        "int f(){int n;while(n>0){n-=1;}return n;}",
    ):
        assert all(not function.loop_invariants for function in inspect(source).functions)


def test_inductive_loop_evidence_describes_a_decreasing_local_for_loop():
    report = inspect("int f(){for(int k=12;k>=4;k-=3){}return 0;}")
    function, = report.functions
    invariant, = function.loop_invariants
    assert invariant.exit_relation == "<="
    assert invariant.step == -3 and invariant.ordinary_exit_interval == (1, 3)
    assert invariant.maximum_latches == 715827882


def test_logical_array_regions_distinguish_capacity_guards_from_initialization():
    source = """
    int f(int size) {
        int a[6], total = 0;
        if (size < 1 || 7 <= size) return 0;
        for (int i = 1; i < size; ++i) {
            a[i] = size;
            total += a[i];
        }
        return total;
    }
    """
    report = inspect(source)
    fn, = report.functions
    scan, = fn.array_regions
    assert scan.bound_status == "proven" and scan.capacity == 6 and scan.first_index == 1
    assert scan.binding == next(row.id for row in report.bindings if row.name == "a")
    assert scan.length_binding == next(row.id for row in report.bindings if row.name == "size")
    guard, = scan.guard_blocks
    assert next(row for row in fn.blocks if row.id == guard).kind == "branch"
    assert any(state.initialized_prefix == 0 for block in fn.blocks for state in block.array_state)

    incomplete, = inspect(source.replace(" || 7 <= size", "")).functions
    region, = incomplete.array_regions
    assert region.bound_status == "conditional" and not region.guard_blocks

    reassigned, = inspect(source.replace("            a[i]", "            size -= 1; a[i]")).functions
    assert not reassigned.array_regions


def test_bounded_integer_returns_propagate_through_two_forwarding_calls():
    report = inspect("""
        int entry(int x){return wrapper(x);}
        int wrapper(int x){return clamp(x);}
        int clamp(int x){if(x < -2) return -2; if(x > 5) return 5; return x;}
        int too_deep(int x){return entry(x);}
        int unchecked(int x){if(x < -2) return -2; return x + 9;}
        int recursive(int x){if(x <= 0) return 1; return recursive(x - 1);}
    """)
    functions = {row.name: row for row in report.functions}
    for name in ("entry", "wrapper", "clamp"):
        result = functions[name].successful_int_return
        assert result is not None and result.interval == (-2, 5)
        assert set(result.return_blocks) == {block.id for block in functions[name].blocks if block.kind == "return"}
    assert functions["entry"].successful_int_return.direct_callees == ["wrapper"]
    assert functions["wrapper"].successful_int_return.direct_callees == ["clamp"]
    assert functions["clamp"].successful_int_return.direct_callees == []
    assert functions["unchecked"].successful_int_return.interval == (-2, 2147483647)
    for name in ("too_deep", "recursive"):
        assert functions[name].successful_int_return is None


def test_return_contract_uses_joined_constants_and_omits_stale_guards():
    report = inspect("""
        int definite(int p){int x; if(p < 0) x = 3; else x = 3; return x;}
        int stale(int p){if(p < 0)return p; p += 1; return p;}
        int global;
        int external(){return global;}
    """)
    functions = {row.name: row for row in report.functions}
    assert functions["definite"].successful_int_return.interval == (3, 3)
    for name in ("stale", "external"):
        assert functions[name].successful_int_return is None


def test_induction_accepts_independent_body_writes_and_rejects_counter_changes():
    source = """
    int f(int n) {
        int total = 0;
        for (int i = 0; i < 10; i = 3 + i) {
            if (i == n) continue;
            total += 1;
        }
        return total;
    }
    """
    function, = inspect(source).functions
    invariant, = function.loop_invariants
    assert invariant.step == 3 and invariant.ordinary_exit_interval == (10, 12)
    changed, = inspect(source.replace("total += 1", "i += 1")).functions
    assert changed.loop_invariants == []
    decreasing, = inspect("int f(int n){while(n>2)--n;return n;}").functions
    invariant, = decreasing.loop_invariants
    assert invariant.step == -1 and invariant.ordinary_exit_interval == (2, 2)


def test_successful_return_bounds_compose_guarded_arithmetic_and_callee_ranges():
    report = inspect("""
        int magnitude(int input) {
            if (input < -4 || input > 5) return 0;
            return (input - 2) * -3;
        }
        int transform(int input) { return 10 - magnitude(input); }
        int checked(int input) {
            if (input < 2147483646) return 2147483646;
            return input + 1;
        }
        int overflow() { return 2147483647 + 1; }
        int state_change(int n) { int x = 1; return magnitude(x = n) + x; }
    """)
    functions = {row.name: row.successful_int_return for row in report.functions}
    assert functions["magnitude"].interval == (-9, 18)
    assert functions["transform"].interval == (-8, 19)
    assert functions["transform"].direct_callees == ["magnitude"]
    assert functions["checked"].interval == (2147483646, 2147483647)
    assert functions["overflow"] is None
    assert functions["state_change"] is None


def test_guarded_prefix_certifies_initialization_only_on_normal_exit():
    source = "int f(int n){int a[8];if(n<0||n>8)return 0;for(int i=0;i<n;i++){a[i]=i;}return 1;}"
    function, = inspect(source).functions
    region, = function.array_regions
    assert region.initializes_on_guard_exit
    for modified in (
        source.replace("||n>8", ""),
        source.replace("a[i]=i;", "if(i==2)break;a[i]=i;"),
        source.replace("a[i]=i;", "a[i]+=i;"),
        source.replace("int i=0", "int i=1"),
    ):
        function, = inspect(modified).functions
        region, = function.array_regions
        assert not region.initializes_on_guard_exit


def test_call_site_distinguishes_callee_global_effects_from_argument_effects():
    report = inspect("""
        int total; int side;
        int update(int value) {total += value; return total;}
        int forward(int value) {return update(value);}
        int f(int n) {return forward(side = n);}
    """)
    functions = {row.name: row for row in report.functions}
    keys = {row.name: row.id for row in report.bindings}
    call, = functions["f"].call_sites
    assert call.callee_global_effects.reads == [keys["total"]]
    assert call.callee_global_effects.writes == [keys["total"]]
    assert set(functions["f"].global_writes) == {keys["total"], keys["side"]}


def test_inductive_latch_bound_uses_only_proven_non_back_edge_values():
    function, = inspect("int f(bool choose){int n;if(choose)n=1;else n=7;while(n<11)n+=3;return n;}").functions
    invariant, = function.loop_invariants
    assert invariant.entry_interval == (1, 7)
    assert invariant.entry_latch_bound == 4
    assert invariant.entry_guard_exit_interval == (13, 13)

    function, = inspect("int f(int n){while(n<3)n+=1;return n;}").functions
    invariant, = function.loop_invariants
    assert invariant.entry_interval is None and invariant.entry_latch_bound is None
    assert invariant.entry_guard_exit_interval is None

    function, = inspect("int f(){for(int n=15;n>20;n-=2){}return 5;}").functions
    invariant, = function.loop_invariants
    assert invariant.entry_interval == (15, 15) and invariant.entry_latch_bound == 0
    assert invariant.entry_guard_exit_interval == (15, 15)

    function, = inspect("int f(bool b){int n;if(b)n=31;else n=2;while(n>6)n-=4;return n;}").functions
    invariant, = function.loop_invariants
    assert invariant.entry_guard_exit_interval == (2, 3)


def test_array_read_preconditions_require_an_unchanged_parameter_and_distinguish_guards():
    report = inspect("""
        int guarded(int n){int a[6]; if(n<-1||n>4)return 0; return a[n+1];}
        int unknown(int n){int a[6]; if(n<-1)return 0; return a[n+1];}
        int changed(int n){int a[6]; n+=2; return a[n+1];}
    """)
    functions = {row.name: row for row in report.functions}
    guarded, = functions["guarded"].array_read_preconditions
    assert guarded.interval == (-1, 4) and guarded.offset == 1
    assert guarded.guard_status == "covered"
    guard, = guarded.guard_blocks
    assert next(row for row in functions["guarded"].blocks if row.id == guard).kind == "branch"
    unknown, = functions["unknown"].array_read_preconditions
    assert unknown.interval == (-1, 4) and unknown.guard_status == "unproved" and not unknown.guard_blocks
    assert not functions["changed"].array_read_preconditions


def test_global_values_flow_through_successful_straight_line_calls_without_stale_writes():
    report = inspect("""
        int g; bool ready;
        int init(){g=7;ready=true;return 0;}
        int forward(){return init();}
        int root(){forward();g=9;return 0;}
        int modified(int n){init();g+=n;return 0;}
        int conditional(bool b){if(b)init();return 0;}
    """)
    functions = {row.name: row for row in report.functions}
    keys = {row.name: row.id for row in report.bindings}
    assert functions["root"].global_postconditions == {keys["g"]: 9, keys["ready"]: True}
    call, = functions["root"].call_sites
    assert call.callee_global_effects.established_values == {keys["g"]: 7, keys["ready"]: True}
    assert functions["modified"].global_postconditions == {keys["ready"]: True}
    assert functions["conditional"].global_postconditions == {}



def test_global_postconditions_join_branches_returns_and_loop_paths():
    report = inspect("""
        int g; int k;
        int init(){g=7;k=1;return 0;}
        int same(bool b){if(b)return init();g=7;k=2;return 0;}
        int empty(){while(true){}return 0;}
        int changing(int n){init();while(n>0){g=6;n--;}return 0;}
        int restored(int n){init();while(n>0){g=6;n--;}g=7;return 0;}
        int unreachable(){if(false)g=8;else g=7;return 0;}
    """)
    functions = {row.name: row for row in report.functions}
    keys = {row.name: row.id for row in report.bindings}
    assert functions["same"].global_postconditions == {keys["g"]: 7}
    assert functions["empty"].global_postconditions == {}
    assert functions["changing"].global_postconditions == {keys["k"]: 1}
    assert functions["restored"].global_postconditions == {keys["g"]: 7, keys["k"]: 1}
    assert functions["unreachable"].global_postconditions == {keys["g"]: 7}
