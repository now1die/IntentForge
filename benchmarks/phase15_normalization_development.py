"""Compare guarded sign normalization and scalar state transfer in development."""
import argparse
import ast
from calendar import monthrange
from datetime import date
from itertools import product
import json
import operator
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from time import perf_counter_ns
from types import SimpleNamespace

from ai.intention_math_development import experiment_mathematical
from vm.behavioral_executor import MiniCOracle

from .phase15_boolean_development import evaluation, inputs as previous_inputs, latency
from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import verify_adaptation
from .phase15_screening import ARCHIVES, DEVELOPMENT_ARCHIVES
from .phase15_semantic_data import Case
from .phase15_state_development import labels

REPORT = DATA.parent / "reports" / "phase15-normalization-development.json"
FRESH = ("pendulum-month-state", "stdlib-negative-output-stride")
CONFIGS = {"boolean": (False, False), "reuse": (False, True), "normalized": (True, True)}

C_HARNESS = """
#include <math.h>
#include <stdio.h>
#define API_SUFFIX(name) name
typedef int CBLAS_INT;
static double stdlib_base_sqrt(double value) { return sqrt(value); }
static int stdlib_strided_stride2offset(int count, int stride) {
    return stride < 0 ? (1-count)*stride : 0;
}
void stdlib_strided_dmeanstdevpn_ndarray(int, double, const double *, int, int, double *, int, int);
static void stdlib_strided_dmeanvarpn_ndarray(int count, double correction, const double *values,
                                            int stride, int offset, double *out, int step, int start) {
    double mean = (values[offset] + values[offset+stride])/count;
    double left = values[offset]-mean;
    double right = values[offset+stride]-mean;
    out[start] = mean;
    out[start+step] = (left*left + right*right)/(count-correction);
}
"""
C_MAIN = """
int main(void) {
    int offset, stride, amplitude;
    while (scanf("%d%d%d", &offset, &stride, &amplitude) == 3) {
        if (offset < 2 || offset > 5 || stride < -2 || stride > 2 || stride == 0 ||
            amplitude < 1 || amplitude > 3) return 2;
        double samples[2] = {0.0, 2.0*amplitude};
        double out[8] = {0.0};
        stdlib_strided_dmeanstdevpn_ndarray(2, 0.0, samples, 1, 0, out, stride, offset);
        printf("%.0f\\n", out[offset+stride]);
    }
    return 0;
}
"""


class January2017(date):
    def add(self, *, months):
        month = self.month + months
        return January2017(self.year, month, min(self.day, monthrange(self.year, month)[1]))


def period_values(path, domain):
    tree = ast.parse(path.read_text(), filename=str(path))
    period = next(node for node in tree.body if isinstance(node, ast.ClassDef) and node.name == "Period")
    iterator = next(node for node in period.body if isinstance(node, ast.FunctionDef) and node.name == "xrange")
    scope = {"operator": operator}
    exec(compile(ast.Module(body=[iterator], type_ignores=[]), str(path), "exec"), scope)
    results = []
    for day, span in domain:
        start = January2017(2017, 1, day)
        receiver = SimpleNamespace(start=start, end=start.add(months=span), _absolute=False, invert=False)
        results.append(tuple(scope["xrange"](receiver, "months"))[-1].day)
    return tuple(results)


def stride_values(path, domain):
    body = "\n".join(line for line in path.read_text().splitlines() if not line.startswith("#include "))
    with TemporaryDirectory(prefix="if-stride-") as directory:
        root = Path(directory)
        source = root / "main.c"
        source.write_text(C_HARNESS + body + C_MAIN)
        run(["cc", "-std=c99", str(source), "-lm", "-o", str(root / "observe")],
            check=True, timeout=15, capture_output=True)
        rows = "".join(f"{offset} {stride} {amplitude}\n" for offset, stride, amplitude in domain)
        result = run([str(root / "observe")], input=rows, check=True, timeout=10, text=True, capture_output=True)
    return tuple(map(int, result.stdout.splitlines()))


def last_day(day, span):
    return min(day, (31, 28, 31, 30, 31)[span])


def deviation(_offset, _stride, amplitude):
    return amplitude


def scaled_multiple(value, unit):
    magnitude = abs(unit)
    if not magnitude:
        return 0
    quotient = (abs(value) // magnitude) * (-1 if value < 0 else 1)
    return (quotient + 1) * magnitude


def parity(oracle):
    observers = ((period_values, "py", last_day), (stride_values, "c", deviation))
    for archive, (native, suffix, expected) in zip(FRESH, observers, strict=True):
        stem = f"development-{archive}"
        peers = ((ARCHIVES.keys() | DEVELOPMENT_ARCHIVES.keys()) - {stem}) | {"manifest-v1", "documented-v1"}
        row, digest = checked_manifest(DATA / f"{stem}.json", archive, sorted(f"{key}.json" for key in peers))
        if row["partition"] != "independent-development":
            raise ValueError("Expected a development-only partition")
        domain = tuple(args for args in product(*(range(lo, hi + 1) for lo, hi in row["ranges"]))
                       if archive != FRESH[1] or args[1] != 0)
        root = DATA / archive
        values = tuple(native(root / f"{side}.{suffix}.txt", domain) for side in ("buggy", "fixed"))
        if values[1] != tuple(expected(*args) for args in domain):
            raise ValueError(f"Independent reference differs for {archive}")
        changed = verify_adaptation(oracle, row, domain, values)
        supplied, held = (tuple(map(tuple, row[key])) for key in ("supplied", "held"))
        if (set(supplied) & set(held) or not set(supplied + held) <= set(domain)
                or not changed.intersection(supplied) or not changed.intersection(held)
                or not set(supplied).difference(changed) or not set(held).difference(changed)):
            raise ValueError(f"Invalid evidence partitions for {archive}")
        evidence = {"manifest_sha256": digest, "native_inputs": len(domain), "changed": len(changed)}
        case = Case(row["family"], row["partition"], row["source"], row["reference"], supplied, held, row["entry"])
        yield case, expected, evidence, domain, values


def authored():
    shared = "int f(int value,int unit){if(unit==0)return 0;int q=value/unit;return (q+1)*unit;}"
    guard = "if (unit < 0 && unit != -2147483648) unit = -unit;\n"
    signed = shared.replace("int q", guard + "int q")
    repeated = "int step(int x){return x+1;} int f(int seed){int first=step(seed);return step(first);}"
    saved = "int h(int x){return x*2;} int f(int live){int saved=live;live=h(live);return h(live);}"
    loop = ("int shift(int n,int bias){return n+bias;} int f(int seed,int count){int state=seed;"
            "for(int i=0;i<count;i++)state=shift(state,i);return state;}")
    rows = [
        ("shared-divisor-multiplier", shared, signed,
         scaled_multiple,
         ((0,0),(5,-2),(-5,-2),(3,2),(0,-3)), ((7,-3),(-7,-3),(10,4),(2,0))),
        ("repeated-direct-call", repeated, repeated.replace("return step(first)", "return step(seed)"),
         lambda value:value+1, ((-4,),(0,),(2,),(7,)), ((-8,),(1,),(9,))),
        ("repeated-call-snapshot", saved, saved.replace("return h(live)", "return h(saved)"),
         lambda value:2*value, ((-3,),(0,),(3,),(6,)), ((-5,),(1,),(8,))),
        ("loop-call-state-reset", loop, loop.replace("shift(state,i)", "shift(seed,i)"),
         lambda seed,count:seed + max(count-1,0),
         ((2,0),(3,1),(5,2),(0,3),(2,4)), ((-2,5),(5,4),(4,0),(1,6))),
    ]
    for name, source, reference, expected, supplied, held in rows:
        yield Case(name, "authored-development", source, reference, supplied, held, "f"), expected, {}


def inputs(oracle):
    yield from (("authored", *row) for row in authored())
    yield from (("fresh_development", case, expected, evidence)
                for case, expected, evidence, _, _ in parity(oracle))
    diagnostics = {"nearest_multiple", "second_first", "quiet_length"}
    yield from (("exposed_diagnostic", case, expected, evidence)
                for _, case, expected, evidence in previous_inputs(oracle) if case.entry in diagnostics)


def generate(source, case, expected, configuration, *, replay=True):
    normalize, reuse = configuration
    return experiment_mathematical(source, case.entry, labels(case, expected), multi_exit=True, boolean=True,
                                   normalize=normalize, reuse_facts=reuse, replay=replay)


def runtime(fixtures):
    samples = {key: [] for key in CONFIGS}
    calls = [(source, case, expected)
             for _, case, expected, _ in fixtures for source in (case.before, case.reference)]
    for order in (tuple(CONFIGS), tuple(reversed(CONFIGS))) * 3:
        for args in calls:
            for name in order:
                start = perf_counter_ns()
                generate(*args, CONFIGS[name], replay=False)
                samples[name].append((perf_counter_ns() - start) / 1e6)
    return {name: latency(rows) for name, rows in samples.items()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--runtime", action="store_true")
    args = parser.parse_args()
    oracle = MiniCOracle()
    fixtures = tuple(inputs(oracle))
    report = runtime(fixtures) if args.runtime else evaluation(fixtures, oracle, configs=CONFIGS, generate=generate)
    if args.check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("Normalization development report differs.")
        print("Normalization development report reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
