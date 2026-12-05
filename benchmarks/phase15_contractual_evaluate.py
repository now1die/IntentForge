"""Shared-pool ranking on project-authored fixtures for contractual semantic v3."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from statistics import median
from time import perf_counter

import sklearn
from sklearn.feature_extraction import DictVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.tree import DecisionTreeClassifier

from ai.intention_context import Example, Requirement
from ai.intention_phase15_contractual import PROFILE, experiment_contractual
from ai.intention_phase15_semantic import experiment_semantic
from analysis_evidence.program import inspect
from vm.behavioral_executor import MiniCOracle

from .phase15_contractual_data import CASES, DEV
from .phase15_evaluate import shipped
from .phase15_semantic_evaluate import (
    ARTIFACT as V2_ARTIFACT, guard_partitions, matches, metrics, outcomes, patch_features, shape_id, vectors,
)

REPORT = V2_ARTIFACT.with_name("phase15-contractual-development-v3.json")
SEED = 15


def partitions():
    seen = guard_partitions()
    exact = {}
    for case in CASES:
        if set(case.held) & set(case.supplied):
            raise ValueError(f"Overlapping vectors in {case.family}")
        for source in (case.before, case.reference):
            digest = sha256(source.encode()).hexdigest()
            prior = (exact.setdefault(digest, case.partition), seen.setdefault(shape_id(source), case.partition))
            if any(value != case.partition for value in prior):
                raise ValueError(f"Cross-partition source or AST shape for {case.family}: {prior}")


def context_features(source):
    evidence = inspect(source)
    return {block.id: {
        f"cfg_kind={block.kind}": 1,
        "reaching_definitions": sum(dep.use == block.id for dep in fn.dependencies),
        "outgoing_edges": sum(edge.source == block.id for edge in fn.edges),
        "scoped_assumptions": len(block.assumptions),
        "known_array_cells": sum(len(array.definitely_initialized) for array in block.array_state),
        "direct_calls": len(fn.call_sites),
        "return_parameter_inputs": len(fn.return_parameter_inputs),
        "recursive_component_size": len(fn.recursive_component),
    } for fn in evidence.functions for block in fn.blocks}


def features(candidate, facts, extended):
    row = patch_features(candidate)
    if extended:
        sites = {ref for edit in candidate["edits"] for ref in edit["evidence"] if ref in facts}
        for site in sorted(sites):
            for name, value in facts[site].items():
                row[name] = row.get(name, 0) + value
    return row


def models(rows, labels):
    if len(set(labels)) < 2:
        raise ValueError("Authored training pools need both held-out matches and disagreements")
    flat, extended = zip(*rows, strict=True)
    fits = []
    for source, model, transform in (
        (flat, LogisticRegression(solver="liblinear", random_state=SEED), False),
        (extended, LogisticRegression(solver="liblinear", random_state=SEED), True),
        (extended, DecisionTreeClassifier(max_depth=3, min_samples_leaf=2, random_state=SEED), True),
    ):
        vectorizer = DictVectorizer(sparse=False)
        model.fit(vectorizer.fit_transform(source), labels)
        fits.append((vectorizer, model, transform))
    return fits


def run(latency=False):
    partitions()
    oracle, generated, trained, labels = MiniCOracle(), [], [], []
    timings = {}

    def measured(name, call, *args, **kwargs):
        start = perf_counter()
        result = call(*args, **kwargs)
        timings.setdefault(name, []).append((perf_counter() - start) * 1000)
        return result

    for case in CASES:
        supplied, held = (vectors(oracle, case, args) for args in (case.supplied, case.held))
        examples = tuple(Example(row.arguments, row.expected) for row in supplied)
        for cohort, source in (("mutations", case.before), ("paired-controls", case.reference)):
            facts = context_features(source)
            matches_reference = matches(oracle, source, case.entry, supplied + held)
            for mode, offered in (("examples", examples), ("code_only", ())):
                requirement = Requirement(examples=offered) if offered else None
                report = measured("contractual-v3", experiment_contractual, source, case.entry, requirement)
                pool = report["candidates"]
                results = outcomes(oracle, pool, case, supplied if offered else (), held)
                if case.partition == DEV and cohort == "mutations" and offered:
                    trained.extend((features(row, facts, False), features(row, facts, True)) for row in pool)
                    labels.extend(int(outcome["supplied"] and outcome["held"]) for outcome in results)
                generated.append((case, cohort, source, facts, matches_reference,
                                  mode, offered, supplied, held, report, results))

    flat, logistic, tree = models(trained, labels)
    weights = json.loads(V2_ARTIFACT.read_text())["weights"]
    rows = []
    for case, cohort, source, facts, matches_reference, mode, offered, supplied, held, report, results in generated:
        orderings = {}
        pool = report["candidates"]
        by_id = {row["id"]: row for row in results}

        def margin(row):
            return sum(value * weights.get(key, 0) for key, value in patch_features(row).items())

        orderings["contractual-v3"] = results
        orderings["frozen-logistic-v2-on-v3"] = [by_id[row["id"]] for row in sorted(pool, key=lambda row: -margin(row))]
        for name, (vectorizer, model, enriched) in (
            ("v3-logistic-without-semantic-context", flat), ("v3-logistic", logistic), ("v3-tree", tree),
        ):
            if not pool:
                orderings[name] = []
                continue
            matrix = vectorizer.transform([features(row, facts, enriched) for row in pool])
            scores = model.predict_proba(matrix)[:, 1]
            orderings[name] = [results[i] for i in sorted(range(len(pool)), key=lambda i: -scores[i])]
            if name == "v3-logistic":
                orderings["v3-hybrid"] = [results[i] for i in sorted(range(len(pool)),
                                           key=lambda i: (pool[i]["cost"], -scores[i]))]
        orderings.setdefault("v3-hybrid", [])
        requirement = Requirement(examples=offered) if offered else None
        for name, candidates in (
            ("v3-single", measured("v3-single", experiment_contractual, source, case.entry, requirement,
                                   pairs=False)["candidates"]),
            ("semantic-v2", measured("semantic-v2", experiment_semantic, source, case.entry, offered)["candidates"]),
            ("shipped-13", measured("shipped-13", shipped, source, case.entry, offered, mode)),
        ):
            orderings[name] = outcomes(oracle, candidates, case, supplied if offered else (), held)
        rows.append({"partition": case.partition, "cohort": cohort, "family": case.family, "mode": mode,
                     "original_matches": matches_reference, "status": report["status"],
                     "trials": report["trials"], "v3_candidates": results,
                     "profiles": {name: metrics(pool, matches_reference, guided=bool(offered))
                                  for name, pool in orderings.items()}})

    report = {"schema_version": 1, "profile": PROFILE, "scikit_learn": sklearn.__version__, "seed": SEED,
              "partition": "project-authored development and selection",
              "manifest_sha256": sha256(Path(__file__).with_name("phase15_contractual_data.py").read_bytes()).hexdigest(),
              "frozen_v2_ranker_sha256": sha256(V2_ARTIFACT.read_bytes()).hexdigest(),
              "programs": len(CASES), "training_candidates": len(labels), "training_positives": sum(labels),
              "calibration": "insufficient_independent_labels", "promotion": "not_evaluated", "rows": rows}
    if latency:
        report["latency_ms"] = {name: {"n": len(values), "median": round(median(values), 3),
                                      "p95": round(sorted(values)[(95 * len(values) + 99) // 100 - 1], 3)}
                                for name, values in timings.items()}
    return report


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check", action="store_true")
    cli.add_argument("--latency", action="store_true")
    args = cli.parse_args()
    result = run(args.latency)
    if args.check:
        assert not args.latency and result == json.loads(REPORT.read_text())
        print("Phase 15 contractual development and selection report reproduced.")
    else:
        print(json.dumps(result, indent=2, sort_keys=True))
