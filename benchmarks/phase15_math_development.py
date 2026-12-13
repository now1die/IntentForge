"""Compare structural and prior mathematical synthesis on exposed development cases."""
import argparse
import json
from statistics import median, quantiles
from time import perf_counter_ns
import tracemalloc

from ai.behavior_oracle import Vector
from ai.intention_context import Example
from functools import partial

from ai.intention_math_development import experiment_mathematical as run_mathematical
from vm.behavioral_executor import MiniCOracle

from ai.intention_affine_returns import experiment_affine_returns

from .phase15_extension import DATA, checked_manifest
from .phase15_relational_math import AUTHORED, REPORT as PRIOR_REPORT, fahrenheit, second_moment
from .phase15_screening import ARCHIVES, DEVELOPMENT_ARCHIVES
from .phase15_semantic_data import Case
from .phase15_semantic_evaluate import metrics, outcomes

experiment_mathematical = partial(run_mathematical, structural=False)

REPORT = DATA.parent / "reports" / "phase15-math-structure-development.json"


def cases():
    for name, before, after, expected, baseline in AUTHORED:
        supplied = tuple((value,) for value in (-4, -1, 0, 2, 4, 6))
        held = tuple((value,) for value in (-7, -2, 1, 3, 5, 8))
        yield "authored", Case(name, "authored-development", before, after, supplied, held, "f"), expected, baseline
    for name, expected in (("development-dank-weather-display", fahrenheit),
                           ("development-fortio-recordn", second_moment)):
        exposures = (ARCHIVES.keys() | DEVELOPMENT_ARCHIVES.keys()) - {name}
        manifest, _ = checked_manifest(DATA / f"{name}.json", DEVELOPMENT_ARCHIVES[name],
                                       tuple(f"{stem}.json" for stem in sorted(exposures)))
        supplied, held = (tuple(map(tuple, manifest[key])) for key in ("supplied", "held"))
        case = Case(name, manifest["partition"], manifest["source"], manifest["reference"], supplied, held, manifest["entry"])
        yield "independently_sourced_development", case, expected, experiment_affine_returns


def replay():
    oracle = MiniCOracle()
    previous = json.loads(PRIOR_REPORT.read_text())
    result = {"authored": {}, "independently_sourced_development": {}}
    for partition, case, expected, _ in cases():
        supplied, held = (tuple(Vector(arguments=args, expected=expected(*args)) for args in rows)
                          for rows in (case.supplied, case.held))
        labels = tuple(Example(row.arguments, row.expected) for row in supplied)
        record = result[partition][case.family] = {}
        for side, source in (("defect", case.before), ("control", case.reference)):
            guided = experiment_mathematical(source, case.entry, labels)
            observations = outcomes(oracle, guided["candidates"], case, supplied, held)
            code_only = experiment_mathematical(source, case.entry)
            record[side] = {
                "guided": metrics(observations, side == "control", guided=True),
                "outcomes": observations,
                "guided_trials": guided["trials"],
                "review_status": guided["status"],
                "code_only": {"candidate_count": len(code_only["candidates"]),
                              "hypothesis_count": len(code_only["hypotheses"]),
                              "abstained": code_only["decision"] == "ABSTAIN"},
                "previous_development_guided": previous[partition][case.family][side]["development"]["metrics"],
            }
    return result


def profile():
    inputs = [(baseline, source, case.entry, tuple(Example(args, expected(*args)) for args in case.supplied))
              for _, case, expected, baseline in cases() for source in (case.before, case.reference)]
    samples = {key: [] for key in ("previous", "structural")}
    outcomes_by_label = {}
    order = (("previous", "structural"), ("structural", "previous")) * 3
    for label in (key for pair in order for key in pair):
        values = []
        digest = []
        for baseline, source, entry, examples in inputs * 5:
            start = perf_counter_ns()
            report = (baseline if label == "previous" else experiment_mathematical)(source, entry, examples)
            values.append((perf_counter_ns() - start) / 1_000_000)
            digest.append((report["status"], [row["id"] for row in report["candidates"]]))
        if samples[label] and digest != outcomes_by_label[label]:
            raise ValueError(f"Outcomes changed across measurements for {label}")
        outcomes_by_label[label] = digest
        samples[label].append({"median_ms": round(median(values), 3),
                               "p95_ms": round(quantiles(values, n=20, method="inclusive")[18], 3)})
    peak = {}
    for label in samples:
        tracemalloc.start()
        try:
            for baseline, source, entry, examples in inputs:
                (baseline if label == "previous" else experiment_mathematical)(source, entry, examples)
            peak[label] = tracemalloc.get_traced_memory()[1]
        finally:
            tracemalloc.stop()
    return {"calls_per_pass": len(inputs) * 5, "passes_ms": samples, "peak_traced_python_bytes": peak}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--profile", action="store_true")
    args = parser.parse_args()
    result = profile() if args.profile else replay()
    if args.check:
        if result != json.loads(REPORT.read_text()):
            raise SystemExit("Mathematical structure development report differs.")
        print("Mathematical structure development report reproduced.")
    else:
        print(json.dumps(result, indent=2, sort_keys=True))
