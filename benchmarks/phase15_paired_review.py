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
SDL = "documented-sdl-scissor-edges-v3"
QUTE = "documented-qutebrowser-tab-parity-v3"
PETGRAPH = "documented-petgraph-node-bound-v3"
HTOP = "documented-htop-uid-width-v3"
MATPLOTLIB = "documented-matplotlib-terminal-glyph-v3"
GNUCASH = "documented-gnucash-fiscal-quarter-v3"
DASK = "documented-dask-rolling-lookback-v3"
THREE = "documented-three-keyframe-origin-v3"
OPENTTD = "documented-openttd-road-snow-v3"
PROCESSING = "documented-processing-stack-lines-v3"
CPYTHON = "documented-cpython-tier-thresholds-v2"
GOOGLETEST = "documented-googletest-shard-display-v2"
NARWHALS = "documented-narwhals-duration-seconds-v2"
UNDERSCORE = "documented-underscore-last-count-v2"
DATE_FNS = "documented-date-fns-weekend-endpoint-v2"
MOMENT = "documented-moment-offset-range-v2"
RAMDA = "documented-ramda-zero-drop-transducer-v2"
TOOLZ = "documented-toolz-iterator-accumulation-v2"
MPMATH = "documented-mpmath-mantissa-type-v2"
PY_FUTURE = "documented-python-future-reciprocal-power-v2"
YARGS = "documented-yargs-leading-zero-decimal-v2"
YUP = "documented-yup-iso-milliseconds-v2"
NUNJUCKS = "documented-nunjucks-explicit-zero-stop-v2"
GSL = "documented-gsl-negative-half-sine-v2"
ARROW = "documented-arrow-reflected-time-difference-v2"
NUMERAL = "documented-numeral-zero-byte-suffix-v2"
COHORTS = {
    "semantic-v2": ("documented-extension-v2", "documented-prime-cache-v2", "documented-bit-width-v2", CLOCK, CPYTHON, GOOGLETEST, NARWHALS, UNDERSCORE, DATE_FNS, MOMENT, RAMDA, TOOLZ, MPMATH, PY_FUTURE, YARGS, YUP, NUNJUCKS, GSL, ARROW, NUMERAL),
    "contractual-v3": (CLOCK, MEDIAN, SLICE, FRACTION, BINOMIAL, MOD1, PANDAS, MATHJS, DART_LCM, RAY, SDL, QUTE, PETGRAPH, HTOP,
                       MATPLOTLIB, GNUCASH, DASK, THREE, OPENTTD, PROCESSING),
}
V4_ARCHIVES = {
    "documented-itertools-pad-v4": "rust-itertools-pad",
    "documented-ricci-signed-parity-v4": "ricci-signed-parity",
    "documented-phaser-zero-selection-v4": "phaser-zero-selection",
    "documented-luanti-trailing-split-v4": "luanti-trailing-split",
    "documented-tennis-round-robin-v4": "tennis-round-robin",
    "documented-hpx-empty-any-of-v4": "hpx-empty-any-of",
    "documented-simple-statistics-quartile-v4": "simple-statistics-quartile",
    "documented-es-toolkit-pull-at-v4": "es-toolkit-pull-at",
    "documented-humanize-whole-year-rounding-v4": "humanize-whole-year-rounding",
    "documented-d3-histogram-upper-threshold-v4": "d3-histogram-upper-threshold",
    "documented-networkx-aperiodic-connectivity-v4": "networkx-aperiodic-connectivity",
    "documented-mljs-triangular-matrix-power-v4": "mljs-triangular-matrix-power",
    "documented-zarr-empty-regular-axis-v4": "zarr-empty-regular-axis",
    "documented-fpdf2-rounded-radius-v4": "fpdf2-rounded-radius",
    "documented-transitions-enum-removal-v4": "transitions-enum-removal",
    "documented-pydantic-zero-interval-bound-v4": "pydantic-zero-interval-bound",
    "documented-xarray-signed-zero-padding-v4": "xarray-signed-zero-padding",
    "documented-pretty-ms-minute-rollover-v4": "pretty-ms-minute-rollover",
    "documented-pillow-zero-height-thumbnail-v4": "pillow-zero-height-thumbnail",
    "documented-jsonschema-prefix-item-path-v4": "jsonschema-prefix-item-path",
}
DEFAULT = "shipped-13"
V4 = "bounded-v4"
COHORT_LABELS = ("documented-defects", "correct-controls")
V4_COHORT_LABELS = ("documented-defect", "matched-control")


def recovery_intervals(paired):
    from .phase2_evaluate import _wilson

    return {key: [round(bound, 6) for bound in _wilson(paired[key], paired["pairs"])]
            for key in ("experimental", "shipped")}


def case_pair(name, labels=COHORT_LABELS):
    manifest_bytes = (ROOT / "phase15_data" / f"{name}.json").read_bytes()
    manifest = json.loads(manifest_bytes)
    filename = f"phase15-{name}.json"
    report = json.loads((ROOT / "reports" / filename).read_text())
    if report["manifest_sha256"] != sha256(manifest_bytes).hexdigest() or report["repository"] != manifest["repository"]:
        raise ValueError(f"Manifest provenance mismatch in {filename}")
    rows = {(row["mode"], row["cohort"]): row for row in report["rows"]}
    required = {(mode, cohort) for mode in ("examples", "code_only")
                for cohort in labels}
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


def summarize(cohorts=COHORTS, labels=COHORT_LABELS):
    defect, control = labels
    report = {}
    for profile, files in cohorts.items():
        pairs = [case_pair(file, labels) for file in files]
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
            faults = [rows[mode, defect]["profiles"] for _, rows in pairs]
            clean = [rows[mode, control]["profiles"] for _, rows in pairs]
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
                rows[mode, defect].get("status", {}).get(profile)
                or rows[mode, defect].get("experimental_status")
                or rows[mode, defect]["semantic_status"]
                for _, rows in pairs
            ]
            dataset[mode] = metrics
        report[profile] = dataset
    return report


def resource_samples(cohorts=COHORTS, labels=COHORT_LABELS):
    """Measure local candidate generation on the already exposed supplied inputs."""
    from functools import partial
    from statistics import median
    from time import perf_counter_ns, process_time_ns
    from types import SimpleNamespace
    import tracemalloc

    from ai.intention_context import Example, Requirement
    from ai.intention_phase15_bounded import experiment_bounded
    from ai.intention_phase15_contractual import experiment_contractual
    from ai.intention_phase15_semantic import experiment_semantic
    from vm.behavioral_executor import MiniCOracle
    from .phase15_evaluate import shipped
    from .phase15_semantic_evaluate import vectors

    oracle = MiniCOracle()
    samples = []
    combined = {}
    for profile, files in cohorts.items():
        for file in files:
            manifest, _ = case_pair(file, labels)
            supplied = tuple(tuple(value) if isinstance(value, list) else (value,) for value in manifest["supplied"])
            entry = manifest["entry"]
            reference = SimpleNamespace(entry=entry, reference=manifest["reference"], family=manifest["family"])
            rows = vectors(oracle, reference, supplied)
            examples = tuple(Example(row.arguments, row.expected) for row in rows)
            for cohort, source in zip(labels, (manifest["source"], manifest["reference"]), strict=True):
                if profile == V4:
                    experimental = partial(experiment_bounded, source, entry, Requirement(examples=examples))
                elif profile == "contractual-v3":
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
                    combined.setdefault((profile, name), []).extend(elapsed)
                    samples.append({"cohort_profile": profile, "manifest": file, "cohort": cohort, "profile": name,
                                    "runs": len(elapsed), "elapsed_ms": [round(value / 1e6, 3) for value in elapsed],
                                    "process_cpu_ms": [round(value / 1e6, 3) for value in cpu],
                                    "median_elapsed_ms": round(median(elapsed) / 1e6, 3),
                                    "median_process_cpu_ms": round(median(cpu) / 1e6, 3),
                                    "peak_traced_python_bytes": peak})
    comparisons = {}
    for (cohort, profile), values in combined.items():
        timings = sorted(values)
        comparisons.setdefault(cohort, {})[profile] = {
            "n": len(values), "median_ms": round(median(timings) / 1e6, 3),
            "p95_ms": round(timings[(95 * len(timings) + 99) // 100 - 1] / 1e6, 3),
        }
    return {"scope": "Local guided candidate generation on exposed cohorts",
            "memory": "New Python allocations in a separate traced call",
            "comparisons": comparisons, "samples": samples}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Check the tracked paired summary.")
    mode.add_argument("--resources", action="store_true", help="Measure local resources on exposed pairs.")
    parser.add_argument("--v4", action="store_true", help="Use the separate frozen V4 cohort.")
    args = parser.parse_args()
    cohorts, labels = ({V4: V4_ARCHIVES}, V4_COHORT_LABELS) if args.v4 else (COHORTS, COHORT_LABELS)
    result = resource_samples(cohorts, labels) if args.resources else summarize(cohorts, labels)
    if args.check:
        filename = "phase15-paired-v4-review.json" if args.v4 else "phase15-paired-review.json"
        expected = ROOT / "reports" / filename
        if result != json.loads(expected.read_text()):
            raise SystemExit("The paired summary differs from the tracked report.")
        print("Phase 15 paired summary reproduced.")
    else:
        print(json.dumps(result, indent=2, sort_keys=True))
