"""Train and compare on authored groups. This runner cannot load a final cohort."""
import argparse
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
import platform
from statistics import median
from time import perf_counter

import sklearn
from sklearn.feature_extraction import DictVectorizer
from sklearn.linear_model import LogisticRegression

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_context import Example
from ai.intention_phase15 import experiment as archived_experiment
from ai.intention_phase15_semantic import PROFILE, experiment_semantic
from vm.behavioral_executor import MiniCOracle

from .phase15_evaluate import shipped
from .phase15_semantic_data import CASES, DEV
from .phase15_training import shape, signature

ARTIFACT = Path(__file__).resolve().parent / "reports" / "phase15-semantic-development-v2.json"
SEED = 15


def shape_id(source):
    return sha256(repr(shape(source)).encode()).hexdigest()


def patch_features(row):
    edits = row["edits"]
    out = {
        "cost": row["cost"], "sites": len(edits), "supplied": row["supplied"], "helpers": row["helpers"],
        "lexical_bindings": len({ref for edit in edits for ref in edit.get("evidence", []) if ref.startswith("binding:")}),
        "functions_touched": len({edit.get("function") for edit in edits}),
    }
    for action in {edit["action"] for edit in edits}:
        out[f"operator={action}"] = sum(edit["action"] == action for edit in edits)
    return out


def matches(oracle, source, entry, vectors):
    return oracle.verify(source, entry, vectors, ExecutionLimits()).status == Status.MATCHES_SUPPLIED_TESTS


def vectors(oracle, case, inputs):
    answer = []
    for args in inputs:
        # Expected output is read from the separate authored reference after compiler admission.
        observed = oracle.verify(case.reference, case.entry, (Vector(arguments=args, expected=0),), ExecutionLimits())
        if not observed.observations:
            observed = oracle.verify(case.reference, case.entry, (Vector(arguments=args, expected=False),), ExecutionLimits())
        if not observed.observations:
            raise ValueError(f"Reference has no observed result for {case.family} / {args}")
        answer.append(Vector(arguments=args, expected=observed.observations[0].actual))
    return tuple(answer)


def guard_partitions():
    seen = {}
    for case in CASES:
        if set(case.supplied) & set(case.held):
            raise ValueError(f"Vector leakage in {case.family}")
        for source in (case.before, case.reference):
            fingerprint = shape_id(source)
            old_partition = seen.setdefault(fingerprint, case.partition)
            if old_partition != case.partition:
                raise ValueError(f"Structural overlap between partitions in {case.family}")
    return seen


def outcomes(oracle, pool, case, supplied, held):
    target = signature(case.reference)
    return [{
        "id": row["id"], "exact": signature(row["source"]) == target,
        "supplied": bool(supplied) and matches(oracle, row["source"], case.entry, supplied),
        "held": matches(oracle, row["source"], case.entry, held),
    } for row in pool]


def metrics(results, original_matches, *, guided):
    recovered = lambda row: row["held"] and (row["supplied"] or not guided)
    return {
        "emitted": len(results), "pool_exact": any(row["exact"] for row in results),
        "pool_recall": any(map(recovered, results)), "top1": bool(results and recovered(results[0])),
        "any_supplied": any(row["supplied"] for row in results),
        "top3": any(map(recovered, results[:3])), "top1_exact": bool(results and results[0]["exact"]),
        "false_alert": original_matches and bool(results), "abstained": not results,
    }


def run(include_latency=False):
    guard_partitions()
    oracle = MiniCOracle()
    generated, train_rows, labels = [], [], []
    timings = defaultdict(list)

    def measure(label, call, *args, **kwargs):
        start = perf_counter()
        result = call(*args, **kwargs)
        timings[label].append(1000 * (perf_counter() - start))
        return result

    for case in CASES:
        supplied, held = (vectors(oracle, case, arguments) for arguments in (case.supplied, case.held))
        examples = tuple(Example(row.arguments, row.expected) for row in supplied)
        report = measure("semantic-v2", experiment_semantic, case.before, case.entry, examples)
        pool = report["candidates"]
        labels_for_pool = outcomes(oracle, pool, case, supplied, held)
        generated.append((case, report, pool, labels_for_pool, examples, supplied, held))
        if case.partition == DEV:
            train_rows.extend(map(patch_features, pool))
            labels.extend(int(row["held"] and row["supplied"]) for row in labels_for_pool)
    weights, intercept = {}, 0.0
    if len(set(labels)) == 2:
        vectorizer = DictVectorizer(sparse=False)
        matrix = vectorizer.fit_transform(train_rows)
        fitted = LogisticRegression(solver="liblinear", random_state=SEED).fit(matrix, labels)
        weights = dict(zip(vectorizer.get_feature_names_out(), fitted.coef_[0].round(9).tolist(), strict=True))
        intercept = round(fitted.intercept_[0].item(), 9)

    def margin(candidate):
        return sum(value * weights.get(key, 0) for key, value in patch_features(candidate).items())

    rows = []
    counts = defaultdict(lambda: defaultdict(int))
    for case, report, pool, labelled, examples, supplied, held in generated:
        labelled_by_id = {row["id"]: row for row in labelled}
        for cohort, program in (("mutations", case.before), ("paired-controls", case.reference)):
            original_matches = matches(oracle, program, case.entry, supplied + held)
            for mode in ("examples", "code_only"):
                guided = mode == "examples"
                offered = examples if guided else ()
                if mode == "code_only" or cohort == "paired-controls":
                    report = measure("semantic-v2", experiment_semantic, program, case.entry, offered)
                    pool = report["candidates"]
                    labelled_by_id = {row["id"]: row for row in outcomes(oracle, pool, case, supplied if guided else (), held)}
                semantic = {
                    "semantic-v2": pool,
                    "logistic-v2": sorted(pool, key=lambda candidate: -margin(candidate)),
                    "hybrid-v2": sorted(pool, key=lambda candidate: (candidate["cost"], -margin(candidate))),
                }
                rankings = {name: [labelled_by_id[row["id"]] for row in candidates] for name, candidates in semantic.items()}
                references = {
                    "semantic-single": measure("semantic-single", experiment_semantic, program, case.entry, offered, pairs=False)["candidates"],
                    "arithmetic-v1": measure("arithmetic-v1", archived_experiment, program, case.entry, offered)["candidates"],
                    "shipped-13": measure("shipped-13", shipped, program, case.entry, offered, mode),
                }
                rankings.update({name: outcomes(oracle, candidates, case, supplied if guided else (), held)
                                 for name, candidates in references.items()})
                summaries = {name: metrics(result, original_matches, guided=guided) for name, result in rankings.items()}
                for name, summary in summaries.items():
                    prefix = f"{case.partition}/{cohort}/{mode}/{name}"
                    counts[prefix]["cases"] += 1
                    counts[prefix]["behavior_differs"] += not original_matches
                    for metric, value in summary.items():
                        counts[prefix][metric] += value
                rows.append({"partition":case.partition, "family":case.family, "cohort":cohort, "mode":mode,
                             "semantic_status":report["status"], "hypotheses":len(report["hypotheses"]),
                             "original_matches":original_matches, "profiles":summaries})
    summary = {"schema_version":2, "profile":PROFILE, "seed":SEED, "python":".".join(platform.python_version_tuple()[:2]),
               "sklearn":sklearn.__version__, "partition":"authored development and selection only",
               "source_manifest_sha256": sha256((Path(__file__).with_name("phase15_semantic_data.py")).read_bytes()).hexdigest(),
               "training_candidates":len(labels), "positive":sum(labels), "weights":weights, "intercept":intercept,
               "calibration":"insufficient_independent_labels", "promotion":"not_evaluated",
               "metrics":dict(counts), "rows":rows}
    if include_latency:
        summary["latency_ms"] = {name: {"n":len(values), "median":round(median(values), 3),
                                         "p95":round(sorted(values)[(95 * len(values) + 99) // 100 - 1], 3)}
                                 for name, values in timings.items()}
    return summary


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check", action="store_true")
    cli.add_argument("--latency", action="store_true")
    args = cli.parse_args()
    result = run(args.latency)
    if args.check:
        assert not args.latency and result == json.loads(ARTIFACT.read_text())
        print("Phase 15 authored semantic development and selection report reproduced.")
    else:
        print(json.dumps(result, indent=2, sort_keys=True))
