"""Compare checked quotient synthesis on development inputs and exposed diagnostics."""
import argparse
from itertools import product
import json
from pathlib import Path
from statistics import median
from subprocess import run
from tempfile import TemporaryDirectory
from time import perf_counter_ns

from ai.behavior_oracle import Vector
from ai.intention_context import Example, Requirement
from ai.intention_math_development import experiment_mathematical
from ai.intention_phase15_bounded import experiment_bounded
from ai.limit_diagnostics import capture_limits
from ai.specification import INT_MAX, INT_MIN
from vm.behavioral_executor import MiniCOracle

from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import verify_adaptation
from .phase15_math_selection_batch import CASES as SELECTION_CASES
from .phase15_screening import ARCHIVES, DEVELOPMENT_ARCHIVES, fingerprint
from .phase15_semantic_data import Case
from .phase15_semantic_evaluate import metrics, outcomes

REPORT = DATA.parent / "reports" / "phase15-quotient-development-v1.json"
ARCHIVE = "alicevision-mask-grid-samples"
STEM = f"development-{ARCHIVE}"
EXPOSED = ("ts-proto-timestamp", "babel-fractional-seconds", "vega-degenerate-arc", "bigjs-explicit-round-down")


def trunc(n, d):
    quotient = abs(n) // abs(d)
    return -quotient if (n < 0) != (d < 0) else quotient


def encoded_pair(n, d):
    quotient, remainder = divmod(n, d)
    return 3 * quotient + remainder


def authored_cases():
    yield (
        Case("signed-pair-with-reversed-declarations", "authored-development",
             "int f(int n,int d){int r=n%d;int q=n/d;return 3*q+r;}",
             """int f(int n,int d){int r=n%d;int q=n/d;
             if((r<0&&d>0)||(r>0&&d<0)){q--;r+=d;}return 3*q+r;}""",
             ((-5,3),(8,-3),(6,3),(-6,3),(9,4),(-9,-4)),
             ((-10,4),(11,-4),(-11,-4),(0,9),(INT_MIN,11),(INT_MAX,-7)), "f"),
        encoded_pair,
    )
    yield (
        Case("floor-of-integer-expression", "authored-development",
             "int f(int base,int delta){return (base+delta)/7;}",
             """int f(int base,int delta){int n=base+delta;int q=n/7;
             if(n%7<0)q--;return q;}""",
             ((-6,0),(-7,0),(-8,0),(3,-4),(7,5),(0,0)),
             ((-17,-3),(-4,1),(10,4),(1,5),(INT_MIN,1),(INT_MAX,0)), "f"),
        lambda base, delta: (base + delta) // 7,
    )
    yield (
        Case("remove-bias-in-forwarded-helper", "authored-development",
             """int part(int base,int k){int combined=base+2*k;return (combined+7)/13;}
             int f(int k,int base){return part(base,k)+2;}""",
             """int part(int base,int k){int combined=base+2*k;return combined/13;}
             int f(int k,int base){return part(base,k)+2;}""",
             ((1,10),(2,1),(2,9),(-1,-12),(0,-1),(4,33)),
             ((3,6),(2,7),(-2,-9),(-2,-11),(10,30),(0,0)), "f"),
        lambda k, base: trunc(base + 2 * k, 13) + 2,
    )
    yield (
        Case("reduce-integer-division-bias", "authored-development",
             "int f(int count){return (count+7)/12;}",
             "int f(int count){return (count+2)/12;}",
             ((0,),(9,),(10,),(17,),(-14,),(-9,)),
             ((-26,),(-15,),(-1,),(21,),(22,),(33,),(34,)), "f"),
        lambda count: trunc(count + 2, 12),
    )


def grid_expected(width, step):
    return -((-width) // step)


def native_columns(archive, side, domain):
    with TemporaryDirectory(prefix="intentforge-alicevision-") as temp:
        path = Path(temp)
        native = (archive / f"{side}-limit.cpp.txt").read_text()
        source = "#include <cmath>\n#include <iostream>\n#include <type_traits>\n"
        if side == "fixed":
            source += (archive / "fixed-helper.hpp.txt").read_text()
        source += f"""
int columns(int width, int step) {{
{native}
    return sxMax;
}}
int main() {{
    int width, step;
    while (std::cin >> width >> step) std::cout << columns(width, step) << '\\n';
}}
"""
        (path / "columns.cpp").write_text(source)
        run(["c++", "-std=c++17", "columns.cpp", "-o", "columns"], cwd=path, check=True, timeout=20)
        payload = "".join(f"{width} {step}\n" for width, step in domain)
        result = run([str(path / "columns")], cwd=path, input=payload, capture_output=True,
                     check=True, text=True, timeout=15)
    return tuple(map(int, result.stdout.splitlines()))


def independent_case(oracle):
    peers = (ARCHIVES.keys() | DEVELOPMENT_ARCHIVES.keys()) - {STEM}
    manifest, digest = checked_manifest(DATA / f"{STEM}.json", ARCHIVE, [f"{name}.json" for name in peers])
    if manifest["partition"] != "independent-development":
        raise ValueError("AliceVision must stay in the development partition")
    for peer in peers:
        row = json.loads((DATA / f"{peer}.json").read_text())
        if (any(row[key].casefold() == manifest[key].casefold() for key in ("repository", "family"))
                or set(fingerprint(row)).intersection(fingerprint(manifest))):
            raise ValueError(f"AliceVision overlaps {peer}")
    supplied, held = (tuple(map(tuple, manifest[key])) for key in ("supplied", "held"))
    domain = tuple(product(*(range(low, high + 1) for low, high in manifest["ranges"])))
    archive = DATA / ARCHIVE
    native = tuple(native_columns(archive, side, domain) for side in ("buggy", "fixed"))
    if native[1] != tuple(grid_expected(*args) for args in domain):
        raise ValueError("Fixed native grid counts disagree with the independent quotient oracle")
    changed = verify_adaptation(oracle, manifest, domain, native)
    if (set(supplied) & set(held) or not set(supplied + held) <= set(domain)
            or not changed.intersection(supplied) or not changed.intersection(held)):
        raise ValueError("Grid evidence requires separate affected supplied and held-out inputs")
    case = Case(manifest["family"], manifest["partition"], manifest["source"], manifest["reference"],
                supplied, held, manifest["entry"])
    return case, grid_expected, {"manifest_sha256": digest, "native_inputs": len(domain), "changed": len(changed)}


def vectors_for(case, expected):
    return tuple(tuple(Vector(arguments=args, expected=expected(*args)) for args in inputs)
                 for inputs in (case.supplied, case.held))


def evaluate(case, source, labels, *, quotients):
    return experiment_mathematical(source, case.entry, labels, multi_exit=True, normalize=True,
                                   reuse_facts=True, replay=True, quotients=quotients)


def observations(oracle, case, source, supplied, held, *, control, quotients=None):
    labels = tuple(Example(vector.arguments, vector.expected) for vector in supplied)
    with capture_limits() as limits:
        if quotients is None:
            report = experiment_bounded(source, case.entry, Requirement(examples=labels))
        else:
            report = evaluate(case, source, labels, quotients=quotients)
    rows = outcomes(oracle, report["candidates"], case, supplied, held)
    return {
        "status": report["status"], "decision": report["decision"], "trials": report.get("trials", 0),
        "limits": sorted(f"{event.kind}/{event.code}" for event in limits),
        "metrics": metrics(rows, control, guided=True), "outcomes": rows,
        "operators": sorted({edit["action"] for candidate in report["candidates"] for edit in candidate["edits"]}),
        "separating_probes": len(report.get("probes", ())),
    }


def compare(oracle, case, expected, *, exposed=False):
    supplied, held = vectors_for(case, expected)
    result = {}
    for side, source in (("defect", case.before), ("control", case.reference)):
        result[side] = {
            name: observations(oracle, case, source, supplied, held, control=side == "control", quotients=option)
            for name, option in (("baseline", False), ("quotient", True))
        }
    if exposed:
        result["frozen_diagnostic"] = observations(oracle, case, case.before, supplied, held, control=False)
    return result


def replay():
    oracle = MiniCOracle()
    independent, expected, provenance = independent_case(oracle)
    authored = {case.family: compare(oracle, case, expected) for case, expected in authored_cases()}
    diagnostics = {}
    for name in EXPOSED:
        row = json.loads((DATA / f"external-selection-{name}.json").read_text())
        case = Case(row["family"], row["partition"], row["source"], row["reference"],
                    tuple(map(tuple, row["supplied"])), tuple(map(tuple, row["held"])), row["entry"])
        _, expected_for_tuple = SELECTION_CASES[name]

        def expected(*args):
            return expected_for_tuple(args)

        diagnostics[name] = compare(oracle, case, expected, exposed=True)
    return {"authored_development": authored, "independent_development": {
                independent.family: provenance | compare(oracle, independent, grid_expected)},
            "exposed_selection_diagnostics": diagnostics}


def latency():
    independent, expected, _ = independent_case(MiniCOracle())
    scenarios = [*authored_cases(), (independent, expected)]
    trials = {False: [], True: []}
    for _ in range(3):
        for order in ((False, True), (True, False)):
            for option in order:
                for case, expected in scenarios:
                    labels = tuple(Example(args, expected(*args)) for args in case.supplied)
                    for source in (case.before, case.reference):
                        start = perf_counter_ns()
                        evaluate(case, source, labels, quotients=option)
                        trials[option].append(round((perf_counter_ns() - start) / 1e6, 3))
    return {name: {"calls": len(values), "median_ms": round(median(values), 3),
                   "p95_ms": sorted(values)[(95 * len(values) + 99) // 100 - 1], "samples_ms": values}
            for name, values in (("baseline", trials[False]), ("quotient", trials[True]))}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--parity", action="store_true")
    mode.add_argument("--latency", action="store_true")
    args = parser.parse_args()
    if args.parity:
        report = independent_case(MiniCOracle())[2]
    elif args.latency:
        report = latency()
    else:
        report = replay()
    if args.check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("Quotient development report differs.")
        print("Quotient development replay reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
