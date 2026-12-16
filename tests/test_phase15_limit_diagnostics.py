from pathlib import Path

from fastapi.testclient import TestClient

from ai import intention_phase15_semantic as semantic
from ai.intention_candidates import Edit
from ai.intention_context import Example
from ai.limit_diagnostics import capture_limits
from backend.app.main import app
from backend.app.routes import behavioral
from execution_service.contracts import Batch
from execution_service.worker import run_batch

SOURCE = "int f(int x){return x-1;}"
EXAMPLES = (Example((1,), 2), Example((6,), 7))


def test_search_budget_and_deadline_remain_separate(monkeypatch):
    def extra(context, _program, _model):
        span = context.parsed.ast.functions[0].body.statements[0].value.span
        return [semantic.Site("test", Edit(span, "x+1"), "f", "return", ())]

    with capture_limits() as expired:
        deadline_report = semantic.search(SOURCE, "f", EXAMPLES, seconds=0)
    assert deadline_report["status"] == "analysis_limited"
    assert {event.kind for event in expired} == {"analysis_deadline"}

    monkeypatch.setattr(semantic, "MAX_TRIALS", 0)
    with capture_limits() as exhausted:
        cap_report = semantic.search(SOURCE, "f", EXAMPLES, augment=extra)
    assert cap_report["status"] == "analysis_limited"
    assert {(e.kind, e.code) for e in exhausted} == {("search_budget", "trial_cap")}


def test_intention_diagnostics_are_opt_in(monkeypatch):
    monkeypatch.setattr(semantic, "MAX_TRIALS", 0)
    client = TestClient(app)
    payload = {"code": "int f(int a,int b){return a-b;}", "engine_version": 13, "mode": "examples",
               "requirement": {"function":"f","examples":[{"args":[1,1],"expected_return":2},
                                                          {"args":[3,4],"expected_return":7}]},
               "include_experiment": True, "experiment_profile": semantic.PROFILE}
    default = client.post("/v1/intention-analysis", json=payload)
    opted = client.post("/v1/intention-analysis", json=payload | {"include_limit_diagnostics": True})
    assert default.status_code == opted.status_code == 200
    data = opted.json()
    assert {"kind": "search_budget", "code": "trial_cap"} in data.pop("limit_diagnostics")
    assert data == default.json()


def test_verification_diagnostics_follow_validated_worker_limits(monkeypatch):
    monkeypatch.setattr(behavioral, "gateway", lambda _request: Path("/unused-test-worker"))
    monkeypatch.setattr(behavioral, "wire", lambda _path, _route, body: {
        "availability": {"status": "available", "detail": "test", "boundary": "isolated-local-v1"},
        "result": run_batch(Batch.model_validate_json(body)).model_dump(),
    })
    client = TestClient(app)
    route = "/v1/behavioral-verification"
    payload = {"source": SOURCE, "entry_point": "f", "vectors": [{"arguments": [5], "expected": 4}],
               "limits": {"steps": 1}}
    default = client.post(route, json=payload)
    opted = client.post(route + "?include_limit_diagnostics=true", json=payload)
    assert default.status_code == opted.status_code == 200
    data = opted.json()
    assert data.pop("limit_diagnostics") == [{"kind": "verification_limit", "code": "STEP_LIMIT"}]
    assert data == default.json()
    assert data["requires_approval"]


def test_projection_work_cap_cannot_be_reported_as_a_deadline(monkeypatch):
    from ai import intention_phase95_flow as flow

    monkeypatch.setattr(flow, "MAX_TERMS", 0)
    with capture_limits() as events:
        result = semantic.search(SOURCE, "f", EXAMPLES, seconds=10)
    assert result["status"] == "analysis_limited"
    assert {(e.kind, e.code) for e in events} == {("projection_limit", "expression_size")}
    with capture_limits() as separate:
        assert not separate


def test_legacy_projection_caps_report_the_specific_resource(monkeypatch):
    from ai import intention_phase95_flow as flow

    monkeypatch.setattr(flow, "MAX_BLOCKS", 0)
    with capture_limits() as events:
        result = semantic.search(SOURCE, "f", EXAMPLES, seconds=10)
    assert result["status"] == "analysis_limited"
    assert {(event.kind, event.code) for event in events} == {
        ("projection_limit", "projected_block_count")
    }
