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
from .phase15_screening import ADDITIONAL_SELECTION_REPORTS, SELECTION_REPORTS, verify
from .phase15_semantic_data import Case
from .phase15_semantic_evaluate import metrics, vectors

REPORT = DATA.parent / "reports" / "phase15-external-selection-ranking-v1.json"


def run(*, extended=False):
    verify()
    partitions()
    oracle = MiniCOracle()
    matrix, labels, training_ids = training_rows(oracle)
    fitted = models(matrix, labels)
    totals = defaultdict(lambda: {"top1": 0, "top3": 0, "recall": 0, "false_alerts": 0})
    results = []
    reports = SELECTION_REPORTS | ADDITIONAL_SELECTION_REPORTS if extended else SELECTION_REPORTS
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
    parser.add_argument("--extended", action="store_true")
    args = parser.parse_args()
    data = run(extended=args.extended)
    report = REPORT.with_name("phase15-external-selection-ranking-etxt.json") if args.extended else REPORT
    if args.check:
        if data != json.loads(report.read_text()):
            raise SystemExit("Independent selection ranking results differ.")
        print("Independent selection ranking report reproduced.")
    else:
        print(json.dumps(data, indent=2, sort_keys=True))
