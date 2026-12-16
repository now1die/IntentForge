"""Check structural synthesis on authored, fresh development and exposed cases."""
import argparse
from itertools import product
import json
from math import isqrt
from statistics import median
from time import perf_counter_ns

from ai.behavior_oracle import Vector
from ai.intention_context import Example
from ai.intention_math_development import experiment_mathematical
from vm.behavioral_executor import MiniCOracle

from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import verify_adaptation
from .phase15_fresh_math_development import expected as pages, parity as exposed_pagination
from .phase15_screening import ARCHIVES, DEVELOPMENT_ARCHIVES
from .phase15_semantic_data import Case
from .phase15_semantic_evaluate import metrics, outcomes

REPORT = DATA.parent / "reports" / "phase15-piecewise-development.json"
FRESH = ("numpy-base-repr-zero", "pydub-final-silence-window")


def digits(n, base, padding):
    length, power = 1, base
    while abs(n) >= power:
        length += 1
        power *= base
    return length + padding + (n < 0)


def quiet_length(length, quiet, minimum):
    return -1 if quiet > length else quiet if quiet >= minimum else 0


class SampledAudio:
    """One signed 16-bit PCM sample per millisecond and the native integer RMS."""
    max_possible_amplitude = 32768

    def __init__(self, samples):
        self.samples = samples

    def __len__(self):
        return len(self.samples)

    def __getitem__(self, index):
        return SampledAudio(self.samples[index])

    @property
    def rms(self):
        return isqrt(sum(value * value for value in self.samples) // len(self))


def native_values(archive, side, domain):
    path = DATA / archive / f"{side}.py.txt"
    scope = {}
    exec(compile(path.read_text(), str(path), "exec"), scope)
    if archive == FRESH[0]:
        return tuple(len(scope["base_repr"](*args)) for args in domain)
    outputs = []
    for length, quiet, minimum in domain:
        if quiet > length:
            outputs.append(-1)
        else:
            audio = SampledAudio((32767,) * (length - quiet) + (0,) * quiet)
            try:
                intervals = scope["detect_silence"](audio, minimum)
            except UnboundLocalError:
                if side != "buggy" or quiet != minimum + 1:
                    raise
                outputs.append(-2)
            else:
                outputs.append(sum(end - start for start, end in intervals))
    return tuple(outputs)


def fresh_cases(oracle):
    for archive, expected in zip(FRESH, (digits, quiet_length), strict=True):
        stem = f"development-{archive}"
        peers = (ARCHIVES.keys() | DEVELOPMENT_ARCHIVES.keys()) - {stem}
        row, digest = checked_manifest(DATA / f"{stem}.json", archive, sorted(f"{key}.json" for key in peers))
        if row["partition"] != "independent-development":
            raise ValueError("Expected a development-only partition")
        domain = tuple(args for args in product(*(range(lo, hi + 1) for lo, hi in row["ranges"]))
                       if archive != FRESH[1] or args[1] <= args[0])
        native = [native_values(archive, side, domain) for side in ("buggy", "fixed")]
        if native[1] != tuple(expected(*args) for args in domain):
            raise ValueError(f"Native reference differs for {archive}")
        changed = verify_adaptation(oracle, row, domain, native)
        supplied, held = (tuple(map(tuple, row[key])) for key in ("supplied", "held"))
        if (set(supplied) & set(held) or not set(supplied + held) <= set(domain)
                or not changed.intersection(supplied) or not changed.intersection(held)):
            raise ValueError(f"Invalid evidence partitions for {archive}")
        yield Case(row["family"], row["partition"], row["source"], row["reference"],
                   supplied, held, row["entry"]), expected, {
                       "manifest_sha256": digest, "native_inputs": len(domain), "changed": len(changed)}


def authored_cases():
    rows = [
        ("division-zero", "int f(int a,int b){return a/b;}",
         "int f(int a,int b){{ if ((b) == 0) return b; return a/b; }}",
         lambda a,b: a//b if b else 0, ((2,0),(5,0),(2,1),(7,2)), ((7,0),(9,2),(1,2))),
        ("relative-boundary", "int f(int a,int b){return a;}",
         "int f(int a,int b){{ if (a < b) return b; return a; }}",
         max, ((1,3),(3,1),(2,2),(4,2),(2,5)), ((8,9),(9,1),(-5,-1))),
        ("relational-operand", "int f(int a,int b,int c){if(a<b)return 1;return 0;}",
         "int f(int a,int b,int c){if(a<c)return 1;return 0;}",
         lambda a,b,c:int(a<c), ((0,2,-1),(2,0,1),(2,0,3),(-1,2,-2),(1,2,1)), ((-4,2,-3),(5,7,1),(7,0,8))),
        ("reuse-product", "int f(int a,int b){int unused=a*b;return a+a;}",
         "int f(int a,int b){int unused=a*b;return a*b;}",
         lambda a,b:a*b, ((1,3),(3,1),(2,2),(4,5),(-2,5)), ((8,9),(9,1),(-5,-1))),
    ]
    for name, before, after, expected, supplied, held in rows:
        yield Case(name, "authored-development", before, after, supplied, held, "f"), expected, {}


def inputs(oracle):
    yield from (("authored", *row) for row in authored_cases())
    yield from (("fresh_development", *row) for row in fresh_cases(oracle))
    _, case, evidence = exposed_pagination()
    yield "exposed_diagnostic", case, pages, evidence


def compare(oracle, case, expected):
    supplied, held = (tuple(Vector(arguments=args, expected=expected(*args)) for args in rows)
                      for rows in (case.supplied, case.held))
    labels = tuple(Example(row.arguments, row.expected) for row in supplied)
    result = {}
    for side, source in (("defect", case.before), ("control", case.reference)):
        result[side] = {}
        for name, structural in (("previous", False), ("piecewise", True)):
            report = experiment_mathematical(source, case.entry, labels, structural=structural, relational=False)
            observed = outcomes(oracle, report["candidates"], case, supplied, held)
            code_only = experiment_mathematical(source, case.entry, structural=structural, relational=False)
            result[side][name] = {
                "metrics": metrics(observed, side == "control", guided=True),
                "outcomes": observed, "trials": report["trials"], "status": report["status"],
                "separating_probes": len(report["probes"]), "decision": report["decision"],
                "code_only_candidates": len(code_only["candidates"]),
            }
    return result


def replay():
    oracle = MiniCOracle()
    result = {}
    for partition, case, expected, evidence in inputs(oracle):
        result.setdefault(partition, {})[case.family] = evidence | compare(oracle, case, expected)
    return result


def runtime():
    fixtures = [(source, case.entry, tuple(Example(args, expected(*args)) for args in case.supplied))
                for _, case, expected, _ in inputs(MiniCOracle()) for source in (case.before, case.reference)]
    samples = {"previous": [], "piecewise": []}
    for order in ((False, True), (True, False), (False, True)):
        for structural in order:
            for source, entry, labels in fixtures:
                start = perf_counter_ns()
                experiment_mathematical(source, entry, labels, structural=structural, relational=False)
                samples["piecewise" if structural else "previous"].append((perf_counter_ns() - start) / 1e6)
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
            raise SystemExit("Piecewise development report differs.")
        print("Piecewise development report reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
