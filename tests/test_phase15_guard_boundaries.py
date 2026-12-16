from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_context import Example
from ai.intention_guard_boundaries import OPERATOR, experiment_guard_boundaries
from vm.behavioral_executor import MiniCOracle


def test_development_guard_boundary_repair_generalizes_to_unseen_values():
    source = "bool admissible(int n){if(3>n)return false;if(n>=9)return false;return true;}"
    examples = tuple(Example((value,), 5 <= value <= 11) for value in (4, 5, 9, 11, 12))
    report = experiment_guard_boundaries(source, "admissible", examples)
    candidates = report["candidates"]
    assert len(candidates) == 1 and len(candidates[0]["edits"]) == 2
    assert {row["action"] for row in candidates[0]["edits"]} == {OPERATOR}
    assert "5>n" in candidates[0]["source"] and "n>=12" in candidates[0]["source"]
    held = tuple(Vector(arguments=(value,), expected=5 <= value <= 11) for value in (-10, 3, 6, 7, 8, 10, 13, 15))
    verdict = MiniCOracle().verify(candidates[0]["source"], "admissible", held, ExecutionLimits())
    assert verdict.status == Status.MATCHES_SUPPLIED_TESTS


def test_development_guard_boundary_abstains_if_evidence_does_not_separate_the_threshold():
    source = "bool keep(int n){if(n<3)return false;return true;}"
    examples = (Example((3,), False), Example((8,), True))
    assert experiment_guard_boundaries(source, "keep", examples)["candidates"] == []
