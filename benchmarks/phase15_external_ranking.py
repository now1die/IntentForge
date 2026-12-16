"""Evaluate authored-trained rankers on archived independent selection candidates."""
import argparse
from collections import defaultdict
from hashlib import sha256
import json

import sklearn

from ai.intention_context import Example, Requirement
from ai.intention_phase15_bounded import experiment_bounded
from vm.behavioral_executor import MiniCOracle

from .phase15_bounded_ranking import candidate_design, rank_orders, training_rows
from .phase15_contractual_evaluate import models, partitions
from .phase15_extension import DATA
from .phase15_math_selection_batch import REPORTS as MATH_SELECTION_REPORTS
from .phase15_paired_review import comparison, recovery_intervals
from .phase15_screening import ADDITIONAL_SELECTION_REPORTS, SELECTION_REPORTS, verify
from .phase15_semantic_data import Case
from .phase15_semantic_evaluate import metrics, vectors

REPORT = DATA.parent / "reports" / "phase15-external-selection-ranking-v1.json"


def selection_summary(rows):
    defects = [row for row in rows if row["cohort"] == "defect"]
    controls = [row for row in rows if row["cohort"] == "control"]
    deterministic = [row["rankers"]["deterministic"]["top1"] for row in defects]
    recalled = [row["rankers"]["deterministic"]["pool_recall"] for row in defects]
    rankers = {}
    for name in defects[0]["rankers"]:
        top1 = [row["rankers"][name]["top1"] for row in defects]
        paired = comparison(top1, deterministic)
        rankers[name] = {
            "top1": sum(top1),
            "top3": sum(row["rankers"][name]["top3"] for row in defects),
            "top1_exact": sum(row["rankers"][name]["top1_exact"] for row in defects),
            "ranking_misses": sum(hit and not ranked for hit, ranked in zip(recalled, top1, strict=True)),
            "control_alerts": sum(row["rankers"][name]["false_alert"] for row in controls),
            "paired_top1_vs_deterministic": paired | {"wilson_95": recovery_intervals(paired)},
        }
    return {
        "defects": len(defects), "controls": len(controls), "pool_recall": sum(recalled),
        "generator_abstentions": sum(row["generated"] == 0 for row in defects),
        "nonempty_pools_without_repair": sum(row["generated"] > 0 and not hit
                                             for row, hit in zip(defects, recalled, strict=True)),
        "rankers": rankers,
    }


def run(*, extended=False, expanded=False):
    verify()
    partitions()
    oracle = MiniCOracle()
    matrix, labels, training_ids = training_rows(oracle)
    fitted = models(matrix, labels)
    totals = defaultdict(lambda: {"top1": 0, "top3": 0, "recall": 0, "false_alerts": 0})
    results = []
    reports = SELECTION_REPORTS | ADDITIONAL_SELECTION_REPORTS if extended or expanded else SELECTION_REPORTS
    if expanded:
        reports |= MATH_SELECTION_REPORTS
    batch_labels = []
    for stem, filename in reports.items():
        path = DATA.parent / "reports" / filename
        archive = path.read_bytes()
        report = json.loads(archive)
        fixture = json.loads((DATA / f"{stem}.json").read_bytes())
        case = Case(fixture["family"], stem, fixture["source"], fixture["reference"],
                    tuple(map(tuple, fixture["supplied"])), tuple(map(tuple, fixture["held"])), fixture["entry"])
        supplied = vectors(oracle, case, case.supplied)
        requirement = Requirement(examples=tuple(Example(row.arguments, row.expected) for row in supplied))
        for row in report["rows"]:
            correct = row["cohort"] == "control"
            source = case.reference if correct else case.before
            pool = experiment_bounded(source, case.entry, requirement)["candidates"]
            observed = row["observations"]
            if expanded and stem in MATH_SELECTION_REPORTS:
                batch_labels.extend(value for value in observed if value["qualifying_label"])
            candidate_ids = [candidate["id"] for candidate in pool]
            if training_ids.intersection(candidate_ids) or candidate_ids != [value["id"] for value in observed]:
                raise ValueError(f"Selection candidate does not match archived independent evidence in {stem}")
            compared = {}
            for name, indices in rank_orders(pool, candidate_design(pool, source), fitted).items():
                outcome = metrics([observed[index] for index in indices], correct, guided=True)
                compared[name] = {"candidate_ids": [candidate_ids[index] for index in indices], **outcome}
                counts = totals[name]
                counts["top1"] += int(outcome["top1"] and not correct)
                counts["top3"] += int(outcome["top3"] and not correct)
                counts["recall"] += int(outcome["pool_recall"] and not correct)
                counts["false_alerts"] += int(outcome["false_alert"])
            results.append({"group": stem, "cohort": row["cohort"], "source_report_sha256": sha256(archive).hexdigest(),
                            "generator_status": row["status"], "generated": len(pool), "rankers": compared})
    if expanded:
        batch = [row for row in results if row["group"] in MATH_SELECTION_REPORTS]
        positives = sum(value["supplied"] and value["held"] for value in batch_labels)
        legacy_labels = sum(bool(row["generated"]) for row in results if row["group"] not in MATH_SELECTION_REPORTS)
        return {
            "schema_version": 2, "scope": "Authored-only model training and independent selection on frozen V4 pools",
            "scikit_learn": sklearn.__version__, "authored_training_candidates": len(labels),
            "new_groups": list(MATH_SELECTION_REPORTS), "new_batch": selection_summary(batch),
            "cumulative": selection_summary(results),
            "labels": {"legacy_top_candidates": legacy_labels, "new_qualifying_candidates": len(batch_labels),
                       "new_positive": positives, "new_negative": len(batch_labels) - positives,
                       "qualifying_total": legacy_labels + len(batch_labels), "minimum_required": 100},
            "calibration": "insufficient_independent_labels", "observations": results,
        }
    return {
        "schema_version": 1, "scope": "Authored development training with independent selection only",
        "scikit_learn": sklearn.__version__, "authored_training_candidates": len(labels),
        "defect_groups": len(reports), "matched_controls": len(reports),
        "candidate_labels": sum(bool(row["generated"]) for row in results),
        "calibration": "insufficient_independent_labels", "rankers": dict(totals), "observations": results,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    scope = parser.add_mutually_exclusive_group()
    scope.add_argument("--extended", action="store_true")
    scope.add_argument("--expanded", action="store_true")
    args = parser.parse_args()
    data = run(extended=args.extended, expanded=args.expanded)
    report = REPORT
    if args.expanded:
        report = REPORT.with_name("phase15-external-selection-ranking-v2.json")
    elif args.extended:
        report = REPORT.with_name("phase15-external-selection-ranking-etxt.json")
    if args.check:
        if data != json.loads(report.read_text()):
            raise SystemExit("Independent selection ranking results differ.")
        print("Independent selection ranking report reproduced.")
    else:
        print(json.dumps(data, indent=2, sort_keys=True))
