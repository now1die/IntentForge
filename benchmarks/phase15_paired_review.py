"""Summarize paired recovery from the frozen, provenance-pinned cohorts."""
import argparse
from hashlib import sha256
import json
from math import comb
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CLOCK = "documented-tick-difference-v3"
MEDIAN = "documented-cyberchef-median-v3"
SLICE = "documented-llama-cpp-slice-v3"
FRACTION = "documented-commons-numbers-fraction-v3"
BINOMIAL = "documented-go-binomial-v3"
MOD1 = "documented-julia-mod1-v3"
PANDAS = "documented-pandas-year-range-v3"
MATHJS = "documented-mathjs-sparse-gcd-v3"
DART_LCM = "documented-dart-more-lcm-v3"
RAY = "documented-ray-bisect-indices-v3"
CPYTHON = "documented-cpython-tier-thresholds-v2"
COHORTS = {
    "semantic-v2": ("documented-extension-v2", "documented-prime-cache-v2", "documented-bit-width-v2", CLOCK, CPYTHON),
    "contractual-v3": (CLOCK, MEDIAN, SLICE, FRACTION, BINOMIAL, MOD1, PANDAS, MATHJS, DART_LCM, RAY),
}
DEFAULT = "shipped-13"


def recovery_intervals(paired):
    from .phase2_evaluate import _wilson

    return {key: [round(bound, 6) for bound in _wilson(paired[key], paired["pairs"])]
            for key in ("experimental", "shipped")}


def case_pair(name):
    manifest_bytes = (ROOT / "phase15_data" / f"{name}.json").read_bytes()
    manifest = json.loads(manifest_bytes)
    filename = f"phase15-{name}.json"
    report = json.loads((ROOT / "reports" / filename).read_text())
    if report["manifest_sha256"] != sha256(manifest_bytes).hexdigest() or report["repository"] != manifest["repository"]:
        raise ValueError(f"Manifest provenance mismatch in {filename}")
    rows = {(row["mode"], row["cohort"]): row for row in report["rows"]}
    required = {(mode, cohort) for mode in ("examples", "code_only")
                for cohort in ("documented-defects", "correct-controls")}
    if len(report["rows"]) != len(rows) or rows.keys() != required:
        raise ValueError(f"Missing or duplicated pairs in {filename}")
    return manifest, rows


def comparison(experimental, shipped):
    if len(experimental) != len(shipped) or not experimental:
        raise ValueError("Each comparison needs aligned nonempty observations")
    experimental_only = sum(exp and not base for exp, base in zip(experimental, shipped, strict=True))
    shipped_only = sum(base and not exp for exp, base in zip(experimental, shipped, strict=True))
    discordant = experimental_only + shipped_only
    p_value = min(1.0, sum(comb(discordant, x) for x in range(min(experimental_only, shipped_only) + 1)) * 2 / (2 ** discordant))
    return {"experimental": sum(experimental), "shipped": sum(shipped), "pairs": len(shipped),
            "experimental_only": experimental_only, "shipped_only": shipped_only, "exact_paired_p": p_value}


def summarize():
    report = {}
    for profile, files in COHORTS.items():
        pairs = [case_pair(file) for file in files]
        repositories = {manifest["repository"] for manifest, _ in pairs}
        family_indices = {}
        for index, (manifest, _) in enumerate(pairs):
            family_indices.setdefault(manifest["family"], []).append(index)
        if len({manifest["source"] for manifest, _ in pairs}) != len(pairs):
            raise ValueError(f"Duplicated defect source for {profile}")
        dataset = {
            "reports": [f"phase15-{file}.json" for file in files],
            "projects": len(repositories), "families": len(family_indices),
            "target_defect_pairs": 20, "additional_defect_pairs_needed": max(0, 20 - len(pairs)),
        }
        for mode in ("examples", "code_only"):
            faults = [rows[mode, "documented-defects"]["profiles"] for _, rows in pairs]
            clean = [rows[mode, "correct-controls"]["profiles"] for _, rows in pairs]
            metrics = {}
            for field in ("pool_recall", "top1", "pool_exact", "top1_exact", "abstained"):
                metrics[field] = comparison([row[profile][field] for row in faults], [row[DEFAULT][field] for row in faults])
            metrics["false_alert"] = comparison(
                [row[profile]["false_alert"] for row in clean], [row[DEFAULT]["false_alert"] for row in clean],
            )
            metrics["top1_wilson_95"] = recovery_intervals(metrics["top1"])
            metrics["families"] = {
                family: {
                    "top1": comparison(
                        [faults[i][profile]["top1"] for i in indices],
                        [faults[i][DEFAULT]["top1"] for i in indices],
                    ),
                    "false_alert": comparison(
                        [clean[i][profile]["false_alert"] for i in indices],
                        [clean[i][DEFAULT]["false_alert"] for i in indices],
                    ),
                }
                for family, indices in sorted(family_indices.items())
            }
            metrics["experimental_outcomes"] = [
                rows[mode, "documented-defects"].get("status", {}).get(profile)
                or rows[mode, "documented-defects"]["semantic_status"]
                for _, rows in pairs
            ]
            dataset[mode] = metrics
        report[profile] = dataset
    return report


def resource_samples():
    """Measure local candidate generation on the already exposed supplied inputs."""
    from functools import partial
    from statistics import median
    from time import perf_counter_ns, process_time_ns
    from types import SimpleNamespace
    import tracemalloc

    from ai.intention_context import Example, Requirement
    from ai.intention_phase15_contractual import experiment_contractual
    from ai.intention_phase15_semantic import experiment_semantic
    from vm.behavioral_executor import MiniCOracle
    from .phase15_evaluate import shipped
    from .phase15_semantic_evaluate import vectors

    oracle = MiniCOracle()
    samples = []
    for profile, files in COHORTS.items():
        for file in files:
            manifest, _ = case_pair(file)
            supplied = tuple(tuple(value) if isinstance(value, list) else (value,) for value in manifest["supplied"])
            entry = manifest["entry"]
            reference = SimpleNamespace(entry=entry, reference=manifest["reference"], family=manifest["family"])
            rows = vectors(oracle, reference, supplied)
            examples = tuple(Example(row.arguments, row.expected) for row in rows)
            for cohort, source in (("documented-defects", manifest["source"]), ("correct-controls", manifest["reference"])):
                if profile == "contractual-v3":
                    experimental = partial(experiment_contractual, source, entry, Requirement(examples=examples))
                else:
                    experimental = partial(experiment_semantic, source, entry, examples)
                baseline = partial(shipped, source, entry, examples, "examples")
                series = {profile: [], DEFAULT: []}
                for _ in range(5):
                    for name, run in ((profile, experimental), (DEFAULT, baseline)):
                        start = perf_counter_ns()
                        cpu = process_time_ns()
                        run()
                        series[name].append((perf_counter_ns() - start, process_time_ns() - cpu))
                for name, run in ((profile, experimental), (DEFAULT, baseline)):
                    tracemalloc.start()
                    try:
                        run()
                        _, peak = tracemalloc.get_traced_memory()
                    finally:
                        tracemalloc.stop()
                    elapsed, cpu = zip(*series[name], strict=True)
                    samples.append({"cohort_profile": profile, "manifest": file, "cohort": cohort, "profile": name,
                                    "runs": len(elapsed), "median_elapsed_ms": round(median(elapsed) / 1e6, 3),
                                    "median_process_cpu_ms": round(median(cpu) / 1e6, 3),
                                    "peak_traced_python_bytes": peak})
    return {"scope": "Local guided candidate generation on exposed cohorts",
            "memory": "New Python allocations in a separate traced call", "samples": samples}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Check the tracked paired summary.")
    mode.add_argument("--resources", action="store_true", help="Measure local resources on exposed pairs.")
    args = parser.parse_args()
    result = resource_samples() if args.resources else summarize()
    if args.check:
        expected = ROOT / "reports" / "phase15-paired-review.json"
        if result != json.loads(expected.read_text()):
            raise SystemExit("The paired summary differs from the tracked report.")
        print("Phase 15 paired summary reproduced.")
    else:
        print(json.dumps(result, indent=2, sort_keys=True))
