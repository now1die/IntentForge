"""Compare checked state and coordinated synthesis on development-only fixtures."""
import argparse
from itertools import product
import json
from statistics import median
from time import perf_counter_ns

import numpy as np
from scipy import special

from ai.behavior_oracle import Vector
from ai.intention_context import Example
from ai.intention_math_development import experiment_mathematical
from vm.behavioral_executor import MiniCOracle

from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import verify_adaptation
from .phase15_piecewise_development import fresh_cases as exposed_cases
from .phase15_screening import ARCHIVES, DEVELOPMENT_ARCHIVES
from .phase15_semantic_data import Case
from .phase15_semantic_evaluate import metrics, outcomes

REPORT = DATA.parent / "reports" / "phase15-state-development.json"
FRESH = ("sparse-zero-order-diff", "scipy-yulesimon-fractional-sf")


def difference_length(n, length, padding):
    extra = int(padding in (1, 3)) + int(padding in (2, 3))
    return length if n == 0 else max(0, length + extra - n)


def survival(doubled):
    return 360360 // (doubled // 2 + 1)


def native(archive, side, domain):
    path = DATA / archive / f"{side}.py.txt"
    scope = {"floor": np.floor, "special": special, "SparseArray": np.ndarray, "concatenate": np.concatenate}
    exec(compile(path.read_text(), str(path), "exec"), scope)
    if archive == FRESH[0]:
        return tuple(len(scope["diff"](np.arange(length), n=n,
                                      prepend=np.array([0]) if padding & 1 else None,
                                      append=np.array([0]) if padding & 2 else None))
                     for n, length, padding in domain)
    return tuple(round(scope["_sf"](None, doubled / 2, 1) * 360360) for doubled, in domain)


def parity(oracle):
    for archive, expected in zip(FRESH, (difference_length, survival), strict=True):
        stem = f"development-{archive}"
        peers = (ARCHIVES.keys() | DEVELOPMENT_ARCHIVES.keys()) - {stem}
        row, digest = checked_manifest(DATA / f"{stem}.json", archive, sorted(f"{key}.json" for key in peers))
        if row["partition"] != "independent-development":
            raise ValueError("Expected a development-only partition")
        domain = tuple(product(*(range(lo, hi + 1) for lo, hi in row["ranges"])))
        values = [native(archive, side, domain) for side in ("buggy", "fixed")]
        if values[1] != tuple(expected(*args) for args in domain):
            raise ValueError(f"Independent reference differs for {archive}")
        changed = verify_adaptation(oracle, row, domain, values)
        supplied, held = (tuple(map(tuple, row[key])) for key in ("supplied", "held"))
        if (set(supplied) & set(held) or not set(supplied + held) <= set(domain)
                or not changed.intersection(supplied) or not changed.intersection(held)):
            raise ValueError(f"Invalid evidence partitions for {archive}")
        case = Case(row["family"], row["partition"], row["source"], row["reference"], supplied, held, row["entry"])
        evidence = {"manifest_sha256": digest, "native_inputs": len(domain), "changed": len(changed)}
        yield archive, case, expected, evidence, domain, values


def authored():
    rows = [
        ("branch-assignment", "int f(int a,int b){int d=a-b;if(a<0)d+=2;return d*2;}",
         "int f(int a,int b){int d=a-b;if(a<0)d+=2;{if(d==0)return 1;return d*2;}}",
         lambda a,b: 2*(a-b+2*(a<0)) or 1,
         ((1,1),(2,2),(-1,1),(3,1),(-2,2),(1,0)), ((4,4),(-3,-1),(-4,2),(5,1))),
        ("loop-exit-state", "int f(int n,int start){int x=start;for(int i=0;i<n;i++){x+=2;}return x;}",
         "int f(int n,int start){int x=start;for(int i=0;i<n;i++){x+=2;}{if(x==0)return 1;return x;}}",
         lambda n,start: start+2*n or 1,
         ((1,-2),(2,-4),(0,0),(1,0),(0,2),(3,-3)), ((3,-6),(4,-6),(5,0))),
        ("forwarded-helper", "int h(int x,int y){int s=x+y;return 2*s;} int f(int x,int y){return h(x,y)+2;}",
         "int h(int x,int y){int s=x+y;{if(s==0)return 1;return 2*s;}} int f(int x,int y){return h(x,y)+2;}",
         lambda x,y: (2*(x+y) or 1)+2,
         ((1,-1),(3,-3),(-2,2),(2,3),(2,0),(-3,1)), ((-5,5),(1,4),(-3,-2))),
        ("paired-boundary-return", "int f(int n){if(n<=0)return 0;return n+2;}",
         "int f(int n){if(n<0)return 0;return (n+2)-1;}",
         lambda n: max(0,n+1), ((-2,),(-1,),(0,),(1,),(2,),(5,)), ((-8,),(3,),(7,))),
    ]
    for family, before, after, expected, supplied, held in rows:
        yield Case(family, "authored-development", before, after, supplied, held, "f"), expected, {}


def inputs(oracle):
    yield from (("authored", *row) for row in authored())
    yield from (("fresh_development", case, expected, evidence)
                for _, case, expected, evidence, _, _ in parity(oracle))
    yield from (("exposed_diagnostic", case, expected, evidence)
                for case, expected, evidence in exposed_cases(oracle) if case.entry == "quiet_length")


def labels(case, expected):
    return tuple(Example(args, expected(*args)) for args in case.supplied)


def replay():
    oracle = MiniCOracle()
    results = {}
    for partition, case, expected, evidence in inputs(oracle):
        supplied, held = (tuple(Vector(arguments=args, expected=expected(*args)) for args in rows)
                          for rows in (case.supplied, case.held))
        result = results.setdefault(partition, {}).setdefault(case.family, dict(evidence))
        for side, source in (("defect", case.before), ("control", case.reference)):
            side_results = result.setdefault(side, {})
            for name, relational in (("previous", False), ("state", True)):
                report = experiment_mathematical(source, case.entry, labels(case, expected), relational=relational)
                predictions = outcomes(oracle, report["candidates"], case, supplied, held)
                side_results[name] = {
                    "metrics": metrics(predictions, side == "control", guided=True), "outcomes": predictions,
                    "trials": report["trials"], "status": report["status"], "decision": report["decision"],
                    "probes": len(report["probes"]),
                }
    return results


def runtime():
    fixtures = [(source, case.entry, labels(case, expected))
                for _, case, expected, _ in inputs(MiniCOracle()) for source in (case.before, case.reference)]
    samples = {"previous": [], "state": []}
    for order in ((False, True), (True, False), (False, True)):
        for relational in order:
            for source, entry, examples in fixtures:
                start = perf_counter_ns()
                experiment_mathematical(source, entry, examples, relational=relational)
                samples["state" if relational else "previous"].append((perf_counter_ns() - start) / 1e6)
    return {profile: {"calls": len(rows), "median_ms": round(median(rows), 3),
                      "p95_ms": round(sorted(rows)[(95 * len(rows) + 99) // 100 - 1], 3)}
            for profile, rows in samples.items()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--runtime", action="store_true")
    args = parser.parse_args()
    report = runtime() if args.runtime else replay()
    if args.check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("State development report differs.")
        print("State development report reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
