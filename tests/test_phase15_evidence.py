from fastapi.testclient import TestClient
from pydantic import ValidationError
import pytest

from ai.intention_presentation import presentation
from analysis_evidence.identity import candidate_identity, source_revision
from backend.app.main import app
from backend.app.routes.intention import ExperimentReport


def test_evidence_routes_use_actual_admitted_profile_and_source():
    source="int add(int a,int b){return a-b;}"
    payload={"code":source,"mode":"examples","engine_version":13,"include_presentation":True,
             "include_experiment":True,"requirement":{"function":"add","examples":[{"args":[1,2],"expected_return":3},
                                                                                {"args":[3,7],"expected_return":10}]}}
    client=TestClient(app)
    response=client.post("/v1/intention-analysis",json=payload)
    assert response.status_code==200
    body=response.json()
    graph=body["presentation"]
    assert graph["source"]["revision"] == source_revision(source)
    items={item["id"]:item for item in graph["items"]}
    assert items["requirement"]["provider"]=="user"
    assert any(item["kind"]=="validation" for item in items.values())
    assert all(item["provider"]!="restricted Mini-C worker" for item in items.values())
    assert all(edge["source"] in items and edge["target"] in items for edge in graph["relations"])
    assert body["experiment"]["candidates"][0]["source"]=="int add(int a,int b){return a+b;}"


def test_abstention_and_counter_evidence_are_preserved():
    source="int f(){return 1;}"
    graph=presentation(source,13,"code_only",None,{"compiler_valid":True,"decision":"AMBIGUOUS","candidates":[
        {"id":"one","category":"symbol","hypothesis":"A possible edit","proposed_code":"int f(){return 2;}",
         "compiler_valid":True,"edits":[],"counter_evidence":[{"kind":"MISSING_REQUIREMENT","detail":"No requirement supplied"}]}]})
    assert any(item.kind=="abstention" for item in graph.items)
    assert any(edge.kind=="contradicts" for edge in graph.relations)
    assert all(item.span is None for item in graph.items)


def test_missing_requirement_is_linked_only_when_expected_behavior_was_not_supplied():
    client = TestClient(app)
    payload = {"code": "int f(int a, int b){return a+b;}", "engine_version": 13,
               "include_presentation": True}
    original = client.post("/v1/intention-analysis", json=payload | {"mode": "code_only"})
    assert original.status_code == 200
    graph = original.json()["presentation"]
    assert any(row["id"] == "missing-requirement" and row["modality"] == "unsupported" for row in graph["items"])
    assert {"source": "decision", "target": "missing-requirement", "kind": "requires"} in graph["relations"]

    supplied = client.post("/v1/intention-analysis", json=payload | {
        "mode": "examples",
        "requirement": {"function": "f", "examples": [{"args": [2, 3], "expected_return": 5}]},
    })
    assert supplied.status_code == 200
    items = supplied.json()["presentation"]["items"]
    assert any(row["id"] == "requirement" for row in items)
    assert not any(row["id"] == "missing-requirement" for row in items)


@pytest.mark.parametrize("profile", [
    "phase15-bounded-arithmetic-v1", "phase15-semantic-v2", "phase15-contractual-v3", "phase15-bounded-v4",
])
def test_opt_in_report_types_keep_legacy_fields_and_validate_source_bound_candidates(profile):
    client = TestClient(app)
    path = "/v1/intention-analysis"
    source = "int add(int a,int b){return a-b;}"
    request = {"code": source, "engine_version": 13, "mode": "examples", "include_presentation": True,
               "requirement": {"function": "add", "examples": [
                   {"args": [1, 2], "expected_return": 3}, {"args": [3, 7], "expected_return": 10},
               ]}}
    baseline = client.post(path, json=request).json()
    response = client.post(path, json=request | {"include_experiment": True, "experiment_profile": profile})
    assert response.status_code == 200
    payload = response.json()
    experiment = payload.pop("experiment")
    assert payload == baseline and "experiment" not in baseline
    assert experiment["profile"] == profile and experiment["revision"] == baseline["presentation"]["source"]["revision"]
    candidate = experiment["candidates"][0]
    revised = source_revision(candidate["source"])
    assert candidate["id"] == candidate_identity(experiment["revision"], revised)
    if profile == "phase15-bounded-arithmetic-v1":
        assert "analysis" not in experiment and "revision" not in candidate
    else:
        assert len(experiment["analysis"]) == 64 and candidate["revision"] == revised
    candidate["source"] += " "
    with pytest.raises(ValidationError):
        ExperimentReport.model_validate(experiment)
