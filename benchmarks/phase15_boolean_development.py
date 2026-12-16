"""Measure Boolean candidate generation separately from same-pool ranking."""
import argparse
from itertools import product
import json
from statistics import median
from subprocess import run
from time import perf_counter_ns

from ai.behavior_oracle import Vector
from ai.intention_math_development import experiment_mathematical
from vm.behavioral_executor import MiniCOracle

from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import verify_adaptation
from .phase15_multi_exit_development import authored as prior_authored, inputs as prior_inputs
from .phase15_predicate_ranking import rank_orders
from .phase15_screening import ARCHIVES, DEVELOPMENT_ARCHIVES
from .phase15_semantic_data import Case
from .phase15_semantic_evaluate import metrics, outcomes
from .phase15_state_development import labels

REPORT = DATA.parent / "reports" / "phase15-boolean-development.json"
FRESH = ("dayjs-negative-second", "rxjs-range-resubscription")
CONFIGS = {"multi_exit": False, "boolean": True}

NODE = """
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const [kind, source, dependency] = process.argv.slice(1);
const cases = JSON.parse(readFileSync(0, 'utf8'));
const url = text => 'data:text/javascript;base64,' + Buffer.from(text).toString('base64');
const raw = readFileSync(source, 'utf8');
let values;
if (kind === 'dayjs-negative-second') {
    const constants = url(readFileSync(dependency, 'utf8'));
    const {default: install} = await import(url(raw.replace('../../constant', constants)));
    const dayjs = () => ({$utils: () => ({p: unit => unit.replace(/s$/, '')})});
    dayjs.locale = () => 'en';
    install(null, class Dayjs {}, dayjs);
    values = cases.map(([ticks]) => dayjs.duration(ticks * 500).seconds());
} else {
    const harness = `
        class Observable {
            constructor(start) { this.start = start; }
            collect(limit) {
                const rows = [];
                this.start({
                    get closed() { return rows.length >= limit; },
                    next(value) { rows.push(value); },
                    complete() {}
                });
                return rows;
            }
        }
    `;
    const sourceWithHarness = raw
        .replace("import { SchedulerAction, SchedulerLike } from '../types';", "")
        .replace("import { Observable } from '../Observable';", harness);
    const {range} = await import(url(stripTypeScriptTypes(sourceWithHarness)));
    values = cases.map(([start, count, limit]) => {
        const sequence = range(start, count);
        sequence.collect(limit);
        return sequence.collect(1)[0] ?? -100;
    });
}
process.stdout.write(JSON.stringify(values));
"""


def duration_second(ticks):
    return (-1 if ticks < 0 else 1) * (abs(ticks) // 2 % 60)


def second_first(start, count, _):
    return start if count else -100


def native(archive, side, domain):
    root = DATA / archive
    suffix = "js" if archive == FRESH[0] else "ts"
    result = run(["node", "--input-type=module", "-e", NODE, archive, str(root / f"{side}.{suffix}.txt"),
                  str(root / "constant.js.txt")],
                 input=json.dumps(domain), text=True, capture_output=True, check=True, timeout=15)
    return tuple(json.loads(result.stdout))


def parity(oracle):
    for archive, expected in zip(FRESH, (duration_second, second_first), strict=True):
        stem = f"development-{archive}"
        peers = ((ARCHIVES.keys() | DEVELOPMENT_ARCHIVES.keys()) - {stem}) | {"manifest-v1", "documented-v1"}
        row, digest = checked_manifest(DATA / f"{stem}.json", archive, sorted(f"{key}.json" for key in peers))
        if row["partition"] != "independent-development":
            raise ValueError("Expected a development-only partition")
        domain = tuple(product(*(range(lo, hi + 1) for lo, hi in row["ranges"])))
        outputs = tuple(native(archive, side, domain) for side in ("buggy", "fixed"))
        if outputs[1] != tuple(expected(*args) for args in domain):
            raise ValueError(f"Independent reference differs for {archive}")
        changed = verify_adaptation(oracle, row, domain, outputs)
        supplied, held = (tuple(map(tuple, row[key])) for key in ("supplied", "held"))
        if (set(supplied) & set(held) or not set(supplied + held) <= set(domain)
                or not changed.intersection(supplied) or not changed.intersection(held)
                or not set(supplied).difference(changed) or not set(held).difference(changed)):
            raise ValueError(f"Invalid evidence partitions for {archive}")
        case = Case(row["family"], row["partition"], row["source"], row["reference"], supplied, held, row["entry"])
        evidence = {"manifest_sha256": digest, "native_inputs": len(domain), "changed": len(changed)}
        yield case, expected, evidence, domain, outputs


def authored():
    rows = [
        ("compare-predicate-results", "int f(int a,int b){if((a<0)==(b<0))return 3;return 7;}",
         "int f(int a,int b){if((a<0)!=(b<0))return 3;return 7;}",
         lambda a,b: 3 if (a < 0) != (b < 0) else 7,
         ((-1,-1),(-1,0),(0,-1),(2,2),(2,-3),(-3,2)), ((-7,8),(-6,-8),(6,0),(0,0))),
        ("reduce-definitely-assigned-guard",
         "int f(int n,int limit){bool active;if(n<0)active=false;else active=true;if(active && (limit>0))return 4;return 2;}",
         "int f(int n,int limit){bool active;if(n<0)active=false;else active=true;if(active)return 4;return 2;}",
         lambda n,_: 4 if n >= 0 else 2,
         ((-1,1),(-1,0),(0,0),(2,2),(3,-3),(-3,-1)), ((-7,8),(7,-8),(6,0),(0,1))),
    ]
    for family, source, reference, expected, supplied, held in rows:
        yield Case(family, "authored-development", source, reference, supplied, held, "f"), expected, {}
    yield next(prior_authored())


def inputs(oracle):
    yield from (("authored", *row) for row in authored())
    yield from (("fresh_development", case, expected, evidence)
                for case, expected, evidence, _, _ in parity(oracle))
    yield from (("exposed_diagnostic", case, expected, evidence)
                for partition, case, expected, evidence in prior_inputs(oracle) if partition != "authored")


def generated(source, case, expected, boolean):
    return experiment_mathematical(source, case.entry, labels(case, expected), multi_exit=True, boolean=boolean)


def evaluation(fixtures, oracle, *, configs=CONFIGS, generate=generated):
    result = {}
    for partition, case, expected, evidence in fixtures:
        supplied, held = (tuple(Vector(arguments=args, expected=expected(*args)) for args in rows)
                          for rows in (case.supplied, case.held))
        record = result.setdefault(partition, {}).setdefault(case.family, dict(evidence))
        for side, source in (("defect", case.before), ("control", case.reference)):
            results = record.setdefault(side, {})
            for name, configuration in configs.items():
                report = generate(source, case, expected, configuration)
                pool = report["candidates"]
                orders, complexity = rank_orders(pool)
                scored = outcomes(oracle, pool, case, supplied, held)
                observed = metrics(scored, side == "control", guided=True)
                results[name] = {
                    "generation": {key: observed[key] for key in
                                   ("emitted", "pool_recall", "pool_exact", "false_alert", "abstained")},
                    "ranking": {rule: ranking_result(scored, order, side == "control")
                                for rule, order in orders.items()},
                    "pool": [row | {"edit_cost": candidate["cost"], "predicate_complexity": list(size),
                                    "replacements": [edit["replacement"] for edit in candidate["edits"]]}
                             for row, candidate, size in zip(scored, pool, complexity, strict=True)],
                    "trials": report["trials"], "status": report["status"], "decision": report["decision"],
                    "separating_probes": len(report["probes"]),
                }
    return result


def ranking_result(scored, order, control):
    ordered = [scored[index] for index in order]
    observed = metrics(ordered, control, guided=True)
    return {key: observed[key] for key in ("top1", "top1_exact", "top3")} | {
        "order": [row["id"] for row in ordered],
        "recovery_ranks": [rank for rank, row in enumerate(ordered, 1) if row["supplied"] and row["held"]],
    }


def latency(rows):
    return {"calls": len(rows), "median_ms": round(median(rows), 3),
            "p95_ms": round(sorted(rows)[(95 * len(rows) + 99) // 100 - 1], 3)}


def runtime(fixtures):
    calls = [(source, case, expected)
             for _, case, expected, _ in fixtures for source in (case.before, case.reference)]
    generation = {key: [] for key in CONFIGS}
    ranking = []
    for order in (tuple(CONFIGS), tuple(reversed(CONFIGS))) * 3:
        for args in calls:
            for name in order:
                start = perf_counter_ns()
                report = generated(*args, CONFIGS[name])
                generation[name].append((perf_counter_ns() - start) / 1e6)
                if name == "boolean" and report["candidates"]:
                    start = perf_counter_ns()
                    rank_orders(report["candidates"])
                    ranking.append((perf_counter_ns() - start) / 1e6)
    return {"generation": {name: latency(rows) for name, rows in generation.items()},
            "ranking_nonempty_boolean_pools": latency(ranking)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--runtime", action="store_true")
    args = parser.parse_args()
    oracle = MiniCOracle()
    fixtures = tuple(inputs(oracle))
    report = runtime(fixtures) if args.runtime else evaluation(fixtures, oracle)
    if args.check:
        archived = json.loads(REPORT.read_text())
        if report != archived:
            differences = []
            for partition in sorted(report.keys() | archived.keys()):
                current, previous = report.get(partition, {}), archived.get(partition, {})
                differences.extend(f"{partition}/{case}" for case in sorted(current.keys() | previous.keys())
                                   if current.get(case) != previous.get(case))
            raise SystemExit(f"Boolean development report differs for {', '.join(differences)}.")
        print("Boolean development report reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
