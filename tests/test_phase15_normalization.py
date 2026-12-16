from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_context import Example
from ai.intention_math_development import experiment_mathematical
from benchmarks.phase15_boolean_development import evaluation
from benchmarks.phase15_normalization_development import CONFIGS, authored, generate
from vm.behavioral_executor import MiniCOracle


def test_normalization_and_state_repair_holdouts():
    records = evaluation(tuple(("authored", *row) for row in authored()), MiniCOracle(),
                         configs=CONFIGS, generate=generate)["authored"]
    for pair in records.values():
        defect = pair["defect"]
        assert defect["boolean"] == defect["reuse"]
        assert defect["normalized"]["generation"]["pool_exact"]
        assert defect["normalized"]["ranking"]["emitted"]["top1"]
        assert defect["normalized"]["decision"] == "ABSTAIN"
        assert pair["control"]["normalized"]["generation"]["abstained"]


def test_guarded_sign_preserves_zero_and_avoids_negating_int_min():
    case, expected, _ = next(authored())
    examples = tuple(Example(args, expected(*args)) for args in case.supplied)
    limits = (Example((1, -2147483648), -2147483648), Example((7, 0), 0))
    report = experiment_mathematical(case.before, case.entry, examples + limits,
                                     multi_exit=True, boolean=True, normalize=True, reuse_facts=True)
    candidate = next(row for row in report["candidates"] if row["edits"][0]["action"] == "normalize_shared_sign")
    vectors = tuple(Vector(arguments=row.args, expected=row.expected_return) for row in limits)
    assert MiniCOracle().verify(candidate["source"], case.entry, vectors, ExecutionLimits()).status == (
        Status.MATCHES_SUPPLIED_TESTS
    )
    assert report["decision"] == "ABSTAIN"


def test_reset_requires_an_unchanged_seed_or_a_lexical_snapshot():
    source = "int h(int x){return x+1;} int f(int seed){int first=h(seed);seed++;return h(first);}"
    examples = (Example((0,), 1), Example((3,), 4), Example((-5,), -4))
    report = experiment_mathematical(source, "f", examples, multi_exit=True, boolean=True, normalize=True)
    assert all(row["operator"] != "restore_saved_state" for row in report["hypotheses"])
