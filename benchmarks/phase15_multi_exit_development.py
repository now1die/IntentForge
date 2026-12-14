"""Replay paired development cases for bounded synthesis across observed exits."""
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
from .phase15_piecewise_development import fresh_cases as piecewise_cases
from .phase15_screening import ARCHIVES, DEVELOPMENT_ARCHIVES
from .phase15_semantic_data import Case
from .phase15_semantic_evaluate import metrics, outcomes
from .phase15_state_development import labels, parity as state_parity

REPORT = DATA.parent / "reports" / "phase15-multi-exit-development.json"
FRESH = ("decimal-negative-nearest", "radashi-zero-range-end")
CONFIGS = {"state": False, "multi_exit": True}

NODE = """
const {readFileSync} = require('node:fs');
const {stripTypeScriptTypes} = require('node:module');
const [kind, source, dependency] = process.argv.slice(1);
const cases = JSON.parse(readFileSync(0, 'utf8'));
async function observe() {
    if (kind === 'decimal-negative-nearest') {
        const Decimal = require(source);
        return cases.map(([value, step, upward]) => Number(new Decimal(value)
            .toNearest(step, upward ? Decimal.ROUND_CEIL : Decimal.ROUND_FLOOR)));
    }
    const typescript = readFileSync(source, 'utf8').replace(
        "import { isFunction } from 'radashi'", () => readFileSync(dependency, 'utf8')
    );
    const js = stripTypeScriptTypes(typescript);
    const {range} = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
    return cases.map(([initial, end, explicitEnd]) => Array.from(
        explicitEnd ? range(initial, end) : range(initial)
    ).length);
}
observe().then(values => process.stdout.write(JSON.stringify(values)));
"""


def nearest(value, step, upward):
    step = abs(step)
    if not step:
        return 0
    quotient = -((-value) // step) if upward else value // step
    return quotient * step


def range_size(initial, end, explicit_end):
    return max(0, end - initial + 1) if explicit_end else max(0, initial + 1)


def native(archive, side, domain):
    root = DATA / archive
    suffix = "js" if archive == FRESH[0] else "ts"
    result = run(["node", "-e", NODE, archive, str(root / f"{side}.{suffix}.txt"),
                  str(root / "isFunction.ts.txt")],
                 input=json.dumps(domain), text=True, capture_output=True, check=True, timeout=15)
    return tuple(json.loads(result.stdout))


def parity(oracle):
    for archive, expected in zip(FRESH, (nearest, range_size), strict=True):
        stem = f"development-{archive}"
        peers = ((ARCHIVES.keys() | DEVELOPMENT_ARCHIVES.keys()) - {stem}) | {"manifest-v1", "documented-v1"}
        row, digest = checked_manifest(DATA / f"{stem}.json", archive, sorted(f"{key}.json" for key in peers))
        if row["partition"] != "independent-development":
            raise ValueError("Expected a development-only partition")
        domain = tuple(args for args in product(*(range(lo, hi + 1) for lo, hi in row["ranges"]))
                       if archive != FRESH[1] or args[2] or args[1] == 0)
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
        ("guard-and-independent-exit", "int f(int a,int b){int d=a-b;if(a<0){return b;}return d*2;}",
         "int f(int a,int b){int d=a-b;if(a<0){return d;}{if((d)==0)return 1;return d*2;}}",
         lambda a, b: a-b if a < 0 else (2*(a-b) or 1),
         ((-3,2),(-5,-2),(-2,3),(1,1),(2,2),(3,0),(1,3),(0,1)), ((-6,8),(8,8),(2,3),(4,1))),
        ("two-forwarded-helper-exits",
         "int h(int x,int y){int r=x*y;int d=x+y;if(x<0)return y;return x;} int f(int x,int y){return h(x,y)+1;}",
         "int h(int x,int y){int r=x*y;int d=x+y;if(x<0)return r;return d;} int f(int x,int y){return h(x,y)+1;}",
         lambda x, y: (x*y if x < 0 else x+y)+1,
         ((-2,3),(-3,-2),(-1,4),(1,5),(0,2),(4,-3)), ((-7,3),(-2,-7),(1,-4),(6,3))),
        ("zero-guard-and-fallback", "int f(int a,int b){int r=a+b;int d=a-b;if(b<=0)return r+1;return d;}",
         "int f(int a,int b){int r=a+b;int d=a-b;if(b<=0){if(r==a)return r;return r+1;}return r;}",
         lambda a, b: a+b+1 if b < 0 else a+b,
         ((-2,-1),(4,-2),(-3,0),(4,0),(2,1),(1,3),(0,5)), ((8,-6),(7,0),(-4,0),(5,8))),
    ]
    for family, before, after, expected, supplied, held in rows:
        yield Case(family, "authored-development", before, after, supplied, held, "f"), expected, {}


def inputs(oracle):
    yield from (("authored", *row) for row in authored())
    yield from (("fresh_development", case, expected, evidence)
                for case, expected, evidence, _, _ in parity(oracle))
    yield from (("exposed_diagnostic", case, expected, evidence)
                for case, expected, evidence in piecewise_cases(oracle) if case.entry == "quiet_length")
    yield from (("exposed_diagnostic", case, expected, evidence)
                for archive, case, expected, evidence, _, _ in state_parity(oracle)
                if archive == "sparse-zero-order-diff")


def replay(fixtures, oracle):
    result = {}
    for partition, case, expected, evidence in fixtures:
        supplied, held = (tuple(Vector(arguments=args, expected=expected(*args)) for args in rows)
                          for rows in (case.supplied, case.held))
        record = result.setdefault(partition, {}).setdefault(case.family, dict(evidence))
        for side, source in (("defect", case.before), ("control", case.reference)):
            results = record.setdefault(side, {})
            for name, multi_exit in CONFIGS.items():
                report = experiment_mathematical(source, case.entry, labels(case, expected), multi_exit=multi_exit)
                scored = outcomes(oracle, report["candidates"], case, supplied, held)
                results[name] = {
                    "metrics": metrics(scored, side == "control", guided=True), "outcomes": scored,
                    "recovery_ranks": [rank for rank, row in enumerate(scored, 1) if row["held"] and row["supplied"]],
                    "trials": report["trials"], "status": report["status"], "decision": report["decision"],
                    "probes": len(report["probes"]),
                }
                if partition == "exposed_diagnostic" and side == "defect":
                    results[name]["ranked_edits"] = [
                        {"cost": row["cost"],
                         "replacements": [edit["replacement"] for edit in row["edits"]]}
                        for row in report["candidates"]
                    ]
    return result


def runtime(fixtures):
    calls = [(source, case.entry, labels(case, expected))
             for _, case, expected, _ in fixtures for source in (case.before, case.reference)]
    samples = {key: [] for key in CONFIGS}
    for order in (tuple(CONFIGS), tuple(reversed(CONFIGS))) * 3:
        for args in calls:
            for name in order:
                start = perf_counter_ns()
                experiment_mathematical(*args, multi_exit=CONFIGS[name])
                samples[name].append((perf_counter_ns() - start) / 1e6)
    return {name: {"calls": len(rows), "median_ms": round(median(rows), 3),
                   "p95_ms": round(sorted(rows)[(95 * len(rows) + 99) // 100 - 1], 3)}
            for name, rows in samples.items()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--runtime", action="store_true")
    args = parser.parse_args()
    oracle = MiniCOracle()
    fixtures = tuple(inputs(oracle))
    report = runtime(fixtures) if args.runtime else replay(fixtures, oracle)
    if args.check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("Multi-exit development report differs.")
        print("Multi-exit development report reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
