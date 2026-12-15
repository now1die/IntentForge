"""Post-freeze reranking, explicit contracts and resource-envelope comparisons."""
import argparse
from collections import Counter
import json
import signal
from statistics import median
from time import perf_counter_ns, process_time_ns

from ai.behavior_oracle import ExecutionLimits
from ai.intention_context import Example, Requirement
from ai.intention_phase15_bounded import experiment_bounded
from ai.intention_phase15_contractual import experiment_contractual
from ai.intention_phase15_semantic import experiment_semantic
from vm.behavioral_executor import MiniCOracle

from .phase15_bounded_ranking import candidate_design, rank_orders, training_rows
from .phase15_contractual_evaluate import models, partitions
from .phase15_evaluate import shipped
from .phase15_paired_review import (
    CLOCK, COHORTS, COHORT_LABELS, DEFAULT, NARWHALS, ROOT, V4,
    V4_ARCHIVES, V4_COHORT_LABELS, case_pair, comparison, recovery_intervals,
)
from .phase15_screening import verify
from .phase15_semantic_data import Case
from .phase15_semantic_evaluate import metrics, outcomes, vectors

REPORT = ROOT / "reports" / "phase15-final-supplement-v1.json"
ENGINES = {V4: experiment_bounded, "contractual-v3": experiment_contractual}
CONTRACTS = {
    "semantic-v2": (NARWHALS, "n", "Nonnegative elapsed whole seconds"),
    "contractual-v3": (CLOCK, "(later - earlier + 98304) % 65536 - 32768", "Signed modular distance on a 65536-tick ring"),
    V4: ("documented-ricci-signed-parity-v4", "n % 2 != 0", "Odd signed integers have nonzero remainder on division by two"),
}
RANKERS = ("deterministic", "logistic_cfg", "logistic_lexical", "tree_lexical", "hybrid_lexical")
STEP_BUDGET = 256
MEASUREMENT_SECONDS = 2


class MeasurementTimeout(BaseException):
    pass


def time_limited(call, *args):
    def stop(_signal, _frame):
        raise MeasurementTimeout

    previous = signal.signal(signal.SIGALRM, stop)
    signal.setitimer(signal.ITIMER_REAL, MEASUREMENT_SECONDS)
    try:
        return call(*args)
    except MeasurementTimeout:
        return {"candidates": [], "status": "measurement_timeout"}
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        signal.signal(signal.SIGALRM, previous)


def evaluate(profile, source, entry, examples):
    if profile == DEFAULT:
        mode = "examples" if examples else "code_only"
        return {"candidates": shipped(source, entry, examples, mode)}
    if profile in ENGINES:
        return ENGINES[profile](source, entry, Requirement(examples=examples) if examples else None)
    return experiment_semantic(source, entry, examples)


def fixture(manifest, case_id):
    def args(key):
        return tuple(tuple(row) if isinstance(row, list) else (row,) for row in manifest[key])
    return Case(manifest["family"], case_id, manifest["source"], manifest["reference"],
                args("supplied"), args("held"), manifest["entry"])


def archive_pool(generated, observed):
    by_id = {row["id"]: row for row in generated}
    ids = [row["id"] for row in observed]
    if len(by_id) != len(generated) or len(set(ids)) != len(ids) or set(ids) != by_id.keys():
        return None
    return [by_id[key] for key in ids]


def run_contract(oracle, profile, case, supplied, held, examples):
    _, expression, rationale = CONTRACTS[profile]
    result = {"case": case.partition, "expression": expression, "rationale": rationale,
              "supplied": len(supplied), "held": len(held), "results": {}}
    for side, source in (("defect", case.before), ("control", case.reference)):
        rows = result["results"].setdefault(side, {})
        for engine in (profile, DEFAULT):
            if engine == DEFAULT:
                pool = shipped(source, case.entry, examples, "explicit", expression)
                status = "evaluated"
            elif engine in ENGINES:
                checked = ENGINES[engine](source, case.entry, Requirement(
                    function=case.entry, return_expression=expression, examples=examples))
                pool, status = checked["candidates"], checked["status"]
            else:
                rows[engine] = {"status": "unsupported_explicit_contract"}
                continue
            observed = outcomes(oracle, pool, case, supplied, held)
            rows[engine] = {"status": status, "metrics": metrics(observed, side == "control", guided=True)}
    return result


def stats(values):
    ordered = sorted(values)
    tail = (95 * len(ordered) + 99) // 100 - 1
    return {"n": len(ordered), "median_ms": round(median(ordered) / 1e6, 3),
            "p95_ms": round(ordered[tail] / 1e6, 3)}


def summarize(rows):
    result = {"matched_defects": sum(r["side"] == "defect" and r["rankings"] is not None for r in rows),
              "matched_controls": sum(r["side"] == "control" and r["rankings"] is not None for r in rows),
              "rankers": {}}
    for name in RANKERS:
        defects = [r["rankings"][name] for r in rows if r["side"] == "defect" and r["rankings"] is not None]
        controls = [r["rankings"][name] for r in rows if r["side"] == "control" and r["rankings"] is not None]
        baseline = [r["rankings"]["deterministic"]["top1"] for r in rows
                    if r["side"] == "defect" and r["rankings"] is not None]
        paired = comparison([r["top1"] for r in defects], baseline) if defects else None
        result["rankers"][name] = {
            **{key: sum(r[key] for r in defects) for key in ("top1", "top3", "pool_recall", "top1_exact", "abstained")},
            "false_alert": sum(r["false_alert"] for r in controls),
            "paired_top1": paired | {"wilson_95": recovery_intervals(paired)} if paired else None,
        }
    return result


def run(*, timed=False):
    verify()
    partitions()
    oracle = MiniCOracle()
    design, targets, training_ids = training_rows(oracle)
    fitted = models(design, targets)
    reports, resource_reports = {}, {}
    for profile, ids in (COHORTS | {V4: V4_ARCHIVES}).items():
        labels = V4_COHORT_LABELS if profile == V4 else COHORT_LABELS
        rows = {"examples": [], "code_only": []}
        samples = {mode: {engine: {"wall": [], "cpu": [], "statuses": Counter()}
                         for engine in (profile, DEFAULT)} for mode in rows}
        contract = None
        for case_id in ids:
            manifest, archived = case_pair(case_id, labels)
            case = fixture(manifest, case_id)
            supplied, held = (vectors(oracle, case, inputs) for inputs in (case.supplied, case.held))
            examples = tuple(Example(v.arguments, v.expected) for v in supplied)
            if case_id == CONTRACTS[profile][0]:
                contract = run_contract(oracle, profile, case, supplied, held, examples)
            for mode in rows:
                offered = examples if mode == "examples" else ()
                for index, (cohort, source) in enumerate(zip(labels, (case.before, case.reference), strict=True)):
                    observed = archived[mode, cohort]["outcomes"]
                    outputs, limits = {}, {}
                    for engine in ((profile, DEFAULT) if (len(rows[mode]) % 2 == 0) else (DEFAULT, profile)):
                        wall, cpu = perf_counter_ns(), process_time_ns()
                        output = (time_limited(evaluate, engine, source, case.entry, offered) if timed
                                  else evaluate(engine, source, case.entry, offered))
                        sample = samples[mode][engine]
                        sample["wall"].append(perf_counter_ns() - wall)
                        sample["cpu"].append(process_time_ns() - cpu)
                        sample["statuses"][output.get("status", "unreported")] += 1
                        pool = outputs[engine] = archive_pool(output["candidates"], observed[engine])
                        if pool is None:
                            limits[engine] = "archive_mismatch"
                        elif not pool:
                            limits[engine] = "no_candidate"
                        else:
                            check = oracle.verify(pool[0]["source"], case.entry, held, ExecutionLimits(steps=STEP_BUDGET))
                            issue = check.execution.issue
                            limits[engine] = issue.code if issue else check.status.value
                    pool = outputs[profile]
                    ranked = None
                    if pool is not None:
                        if training_ids.intersection(row["id"] for row in pool):
                            raise ValueError("Final candidate overlaps authored training")
                        ranked = {rule: metrics([observed[profile][i] for i in order], index == 1,
                                                guided=bool(offered))
                                  for rule, order in rank_orders(pool, candidate_design(pool, source) if pool else [], fitted).items()}
                    if ranked is not None:
                        # Retain the per-case success flags used by the paired summary.
                        ranked = {rule: {key: value for key, value in score.items() if key in {
                            "top1", "top3", "pool_recall", "top1_exact", "abstained", "false_alert",
                        }} for rule, score in ranked.items()}
                    rows[mode].append({"case": case_id, "family": case.family, "side": "control" if index else "defect",
                                       "rankings": ranked, "step_budget_outcomes": limits})
        modes = {}
        for mode, items in rows.items():
            modes[mode] = {
                "summary": summarize(items),
                "cases": [row | {"rankings": {rule: data["top1"] for rule, data in row["rankings"].items()}
                                 if row["rankings"] is not None else None} for row in items],
                "step_budget": {engine: dict(Counter(row["step_budget_outcomes"][engine] for row in items))
                                for engine in (profile, DEFAULT)},
            }
        reports[profile] = {"modes": modes, "explicit_contract": contract}
        resource_reports[profile] = {mode: {engine: {"wall": stats(sample["wall"]), "cpu": stats(sample["cpu"]),
                                                     "generation_statuses": dict(sample["statuses"])}
                                           for engine, sample in sides.items()} for mode, sides in samples.items()}
    return {"version": 1, "training": "Existing bounded ranking recipe refit on authored development only",
            "authored_training_candidates": len(targets), "step_budget": STEP_BUDGET, "profiles": reports,
            "resource_scope": "One local generation call per source and mode. Step budget applies to held-out verification of the archived top candidate.",
            "status_scope": "Timed generation uses a two-second local watchdog. Analysis-limited remains a combined engine status. Total-process memory was not measured."}, resource_reports


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    flags = parser.add_mutually_exclusive_group()
    flags.add_argument("--check", action="store_true")
    flags.add_argument("--resources", action="store_true")
    args = parser.parse_args()
    report, resources = run(timed=args.resources)
    if args.check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("Final supplement differs.")
        print("Final supplement reproduced.")
    else:
        print(json.dumps(resources if args.resources else report, indent=2, sort_keys=True))
