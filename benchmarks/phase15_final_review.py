"""Build separate final promotion reviews from frozen results and archived timing."""
import argparse
from hashlib import sha256
import json

from .phase15_paired_review import (
    COHORT_LABELS,
    COHORTS,
    DEFAULT,
    ROOT,
    V4,
    V4_ARCHIVES,
    V4_COHORT_LABELS,
    case_pair,
    comparison,
    recovery_intervals,
    summarize,
)

CONFIGURATION_ARTIFACTS = {
    "semantic-v2": "benchmarks/reports/phase15-semantic-development-v2.json",
    "contractual-v3": "benchmarks/reports/phase15-contractual-development-v3.json",
    V4: "benchmarks/phase15_data/bounded-v4-freeze.json",
}
TIMING_ARTIFACTS = {
    "semantic-v2": "audit/phase15/performance/frozen-v2-complete-cohort-resources.json",
    "contractual-v3": "audit/phase15/performance/frozen-v3-complete-cohort-resources.json",
    V4: "audit/phase15/performance/frozen-v4-complete-cohort-resources.json",
}
METRICS = ("top1", "top3", "pool_recall", "top1_exact", "pool_exact", "any_supplied", "abstained", "false_alert")


def write_or_check(check):
    completed = COHORTS | {V4: V4_ARCHIVES}
    summaries = summarize() | summarize({V4: V4_ARCHIVES}, V4_COHORT_LABELS)
    for profile, files in completed.items():
        labels = V4_COHORT_LABELS if profile == V4 else COHORT_LABELS
        filename = ROOT / "reports" / f"phase15-final-{profile}.json"
        report = final_report(profile, files, labels, summaries[profile])
        if check:
            if report != json.loads(filename.read_text()):
                raise SystemExit(f"Final promotion review differs for {profile}.")
            print(f"Final promotion review reproduced for {profile}.")
        else:
            filename.write_text(json.dumps(report, indent=2, sort_keys=True) + "\n")


def final_report(profile, files, labels, summary):
    defect, control = labels
    cases = [case_pair(file, labels) for file in files]
    size = len(cases)
    if size != 20 or summary["projects"] != size or summary["families"] != size:
        raise ValueError(f"Expected twenty independently sourced pairs for {profile}")

    evidence_modes = {}
    for mode in ("examples", "code_only"):
        metrics = {}
        for field in METRICS:
            side = control if field == "false_alert" else defect
            observations = [rows[mode, side]["profiles"] for _, rows in cases]
            result = comparison([row[profile][field] for row in observations],
                                [row[DEFAULT][field] for row in observations])
            metrics[field] = result | {"wilson_95": recovery_intervals(result)}
        evidence_modes[mode] = metrics | {
            "experimental_outcomes": summary[mode]["experimental_outcomes"],
        }

    timing_path = TIMING_ARTIFACTS[profile]
    timings = json.loads((ROOT.parent / timing_path).read_text())
    runs = timings["comparisons"][profile]
    sampled = {(row["manifest"], row["cohort"], row["profile"]): row["runs"]
               for row in timings["samples"] if row["cohort_profile"] == profile}
    expected = {(name, side, engine): 5 for name in files for side in labels for engine in (profile, DEFAULT)}
    if sampled != expected or any(row["n"] != 10 * size for row in runs.values()):
        raise ValueError(f"Incomplete performance evidence for {profile}")
    median_ratio = runs[profile]["median_ms"] / runs[DEFAULT]["median_ms"]
    p95_ratio = runs[profile]["p95_ms"] / runs[DEFAULT]["p95_ms"]

    guided = evidence_modes["examples"]
    paired_top1 = guided["top1"]
    gain = 100 * (paired_top1["experimental"] - paired_top1["shipped"]) / size
    gates = {
        "absolute_gain_at_least_10_percentage_points": gain >= 10,
        "two_sided_exact_p_below_0_05": paired_top1["exact_paired_p"] < 0.05,
        "zero_additional_flagged_clean_controls": all(evidence["false_alert"]["experimental_only"] == 0
                                                     for evidence in evidence_modes.values()),
        "median_at_most_1_25_times_shipped": median_ratio <= 1.25,
        "p95_at_most_1_5_times_shipped": p95_ratio <= 1.5,
        "no_historical_supported_regressions": None,
        "source_binding_and_explicit_review_preserved": True,
    }
    configuration = CONFIGURATION_ARTIFACTS[profile]
    case_hashes = [sha256((ROOT / "phase15_data" / f"{name}.json").read_bytes()).hexdigest() for name in files]
    return {
        "profile": profile,
        "comparator": DEFAULT,
        "configuration_artifact": configuration,
        "configuration_artifact_sha256": sha256((ROOT.parent / configuration).read_bytes()).hexdigest(),
        "cohort_manifest_sha256": sha256("".join(case_hashes).encode()).hexdigest(),
        "denominators": {"defects": size, "controls": size, "projects": size, "families": size},
        "per_family_artifact": ("benchmarks/reports/phase15-paired-v4-review.json" if profile == V4
                                else "benchmarks/reports/phase15-paired-review.json"),
        "primary_metric": "Guided top-ranked held-out behavioral recovery",
        "evidence": evidence_modes,
        "performance": {"artifact": timing_path, "scope": timings["scope"], "by_profile": runs,
                        "median_ratio": round(median_ratio, 6), "p95_ratio": round(p95_ratio, 6)},
        "promotion": {
            "absolute_gain_percentage_points": gain,
            "eligible": all(gate is True for gate in gates.values()),
            "gates": gates,
            "historical_regression_evidence": "Frozen authored reports reproduced. Zero regressions across all historical supported cases were not established by this evaluation.",
            "approval_evidence": "Source-bound candidate and explicit-approval regression checks passed separately.",
        },
        "independent_adaptation_review": "pending",
        "reports": summary["reports"],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    write_or_check(parser.parse_args().check)
