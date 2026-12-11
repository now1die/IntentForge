"""Compare alternative rankings of the same authored bounded v4 candidate pools."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path

import sklearn

from ai.intention_context import Example, Requirement
from ai.intention_phase15_bounded import PROFILE, experiment_bounded
from vm.behavioral_executor import MiniCOracle

from .phase15_contractual_data import CASES
from .phase15_contractual_evaluate import DEV, context_features, features, models, partitions
from .phase15_semantic_evaluate import matches, metrics, outcomes, vectors

HERE = Path(__file__).resolve().parent
REPORT = HERE / "reports" / "phase15-bounded-authored-ranking-v2.json"
CURRENT_DIGESTS = HERE / "phase15_data" / "bounded-authored-engine-current.json"


def lexical_features(candidate, facts):
    result = features(candidate, facts, True)
    references = [[ref for ref in row["evidence"] if ref.startswith("binding:")] for row in candidate["edits"]]
    counts = Counter(ref for refs in references for ref in set(refs))
    result["lexical_bindings_touched"] = len(counts)
    result["shared_edited_bindings"] = sum(count > 1 for count in counts.values())
    result["edits_with_lexical_evidence"] = sum(bool(refs) for refs in references)
    result["checked_contract_edits"] = sum(row.get("requirement_origin") is not None for row in candidate["edits"])
    return result


def candidate_design(pool, source):
    facts = context_features(source)
    return [(features(candidate, facts, True), lexical_features(candidate, facts)) for candidate in pool]


def candidate_pools(oracle, case):
    supplied = vectors(oracle, case, case.supplied)
    held = vectors(oracle, case, case.held)
    requirement = Requirement(examples=tuple(Example(row.arguments, row.expected) for row in supplied))
    for cohort, source in (("mutation", case.before), ("control", case.reference)):
        pool = experiment_bounded(source, case.entry, requirement)["candidates"]
        observed = outcomes(oracle, pool, case, supplied, held)
        correct = matches(oracle, source, case.entry, supplied + held)
        yield cohort, pool, candidate_design(pool, source), observed, correct


def training_rows(oracle):
    training, labels, candidate_ids = [], [], set()
    for case in CASES:
        if case.partition != DEV:
            continue
        _, pool, design, observed, _ = next(candidate_pools(oracle, case))
        training.extend(design)
        labels.extend(int(row["supplied"] and row["held"]) for row in observed)
        candidate_ids.update(row["id"] for row in pool)
    return training, labels, candidate_ids


def rank_orders(pool, design, fitted):
    baseline, logistic, tree = fitted
    orders = {"deterministic": list(range(len(pool)))}
    for name, (vectorizer, model, enriched) in (
        ("logistic_cfg", baseline), ("logistic_lexical", logistic), ("tree_lexical", tree),
    ):
        ranking = []
        if design:
            matrix = vectorizer.transform([row[int(enriched)] for row in design])
            scores = model.predict_proba(matrix)[:, 1]
            ranking = sorted(range(len(pool)), key=lambda index: -scores[index])
        orders[name] = ranking
        if name == "logistic_lexical":
            orders["hybrid_lexical"] = sorted(ranking, key=lambda index: pool[index]["cost"])
    return orders


def run():
    partitions()
    oracle = MiniCOracle()
    training, labels, _ = training_rows(oracle)
    fitted = models(training, labels)
    samples_out = []
    for case in CASES:
        if case.partition == DEV:
            continue
        for cohort, pool, design, observed, correct in candidate_pools(oracle, case):
            comparisons = {name: metrics([observed[index] for index in order], correct, guided=True)
                           for name, order in rank_orders(pool, design, fitted).items()}
            samples_out.append({"family": case.family, "cohort": cohort, "matches_reference": correct,
                                "candidates": len(pool), "comparisons": comparisons})

    return {
        "profile": PROFILE,
        "engine_sha256": {
            name: sha256((HERE.parent / "ai" / f"intention_phase15_{name}.py").read_bytes()).hexdigest()
            for name in ("bounded", "contractual", "semantic")
        },
        "scikit_learn": sklearn.__version__,
        "scope": "authored development and selection only",
        "manifest_sha256": sha256((HERE / "phase15_contractual_data.py").read_bytes()).hexdigest(),
        "training_candidates": len(labels),
        "training_positives": sum(labels),
        "independent_labels": 0,
        "calibration": "insufficient_independent_labels",
        "selection": samples_out,
    }


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check", action="store_true")
    report = run()
    if cli.parse_args().check:
        frozen = json.loads(REPORT.read_text())
        frozen["engine_sha256"] = json.loads(CURRENT_DIGESTS.read_text())
        if report != frozen:
            raise SystemExit("The authored bounded ranking report differs.")
        print("Phase 15 authored bounded ranking report reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
