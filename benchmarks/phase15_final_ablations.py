"""Replay recommendation constraints on identical frozen candidate pools."""
import argparse
import json
from statistics import median

from .phase15_final_review import TIMING_ARTIFACTS
from .phase15_paired_review import COHORTS, COHORT_LABELS, DEFAULT, ROOT, V4, V4_ARCHIVES, V4_COHORT_LABELS, case_pair, comparison, recovery_intervals

REPORT = ROOT / "reports" / "phase15-final-ablations-v1.json"
POLICIES = {"top_one": lambda pool: pool[:1], "top_three": lambda pool: pool[:3],
            "unique_only": lambda pool: pool if len(pool) == 1 else []}


def replay():
    reports = {}
    for profile, files in (COHORTS | {V4: V4_ARCHIVES}).items():
        labels = V4_COHORT_LABELS if profile == V4 else COHORT_LABELS
        cases = [case_pair(file, labels) for file in files]
        archived = json.loads((ROOT / "reports" / f"phase15-final-{profile}.json").read_text())
        modes = {}
        for mode in ("examples", "code_only"):
            policies = {}
            for name, choose in POLICIES.items():
                sides = {}
                for engine in (profile, DEFAULT):
                    defects = [choose(rows[mode, labels[0]]["outcomes"][engine]) for _, rows in cases]
                    controls = [choose(rows[mode, labels[1]]["outcomes"][engine]) for _, rows in cases]
                    held = [any(c["held"] and (mode == "code_only" or c["supplied"]) for c in pool)
                            for pool in defects]
                    sides[engine] = {
                        "held_out": held, "exact": [any(c["exact"] for c in pool) for pool in defects],
                        "defect_abstention": [not pool for pool in defects],
                        "control_alert": [bool(pool) for pool in controls],
                    }
                metrics = {}
                for metric in sides[profile]:
                    paired = comparison(sides[profile][metric], sides[DEFAULT][metric])
                    metrics[metric] = paired | {"wilson_95": recovery_intervals(paired)}
                if name in {"top_one", "top_three"}:
                    field = {"top_one": "top1", "top_three": "top3"}[name]
                    if metrics["held_out"] != archived["evidence"][mode][field]:
                        raise ValueError(f"{profile} {mode} {field} differs from frozen report")
                policies[name] = metrics
            modes[mode] = policies
        family_path = ROOT.parent / archived["per_family_artifact"]
        family_report = json.loads(family_path.read_text())[profile]
        family = {mode: family_report[mode]["families"] for mode in modes}
        observations = {
            side: {
                "confirmed_mismatches": sum(rows["examples", cohort].get("original_supplied") == "MISMATCHES_SUPPLIED_TESTS"
                                            for _, rows in cases),
                "total": len(cases),
                "recorded": sum("original_supplied" in rows["examples", cohort] for _, rows in cases),
            }
            for side, cohort in zip(("defects", "controls"), labels, strict=True)
        }
        timing = json.loads((ROOT.parent / TIMING_ARTIFACTS[profile]).read_text())
        resources = {}
        for engine in (profile, DEFAULT):
            samples = [row for row in timing["samples"]
                       if row["cohort_profile"] == profile and row["profile"] == engine]
            resources[engine] = {
                "median_case_cpu_ms": round(median(row["median_process_cpu_ms"] for row in samples), 6),
                "max_peak_traced_python_bytes": max(row["peak_traced_python_bytes"] for row in samples),
                "cases": len(samples),
            }
        reports[profile] = {"evidence": modes, "families": family, "original_supplied": observations,
                            "resource_scope": timing["scope"], "memory_scope": timing["memory"],
                            "resources": resources}
    return {"version": 1, "scope": "Post-generation policies on identical archived pools. No fitting or added evidence.",
            "profiles": reports}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    report = replay()
    if parser.parse_args().check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("Final ablations differ.")
        print("Final same-pool ablations reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
