"""Replay the documented Go binomial guard against pinned native code."""
import argparse
from hashlib import sha256
from itertools import product
import json
from math import comb
import os
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from vm.behavioral_executor import MiniCOracle

from .phase15_contractual_data import CASES
from .phase15_contractual_evaluate import REPORT as V3_FREEZE
from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import V3_EXPOSURES, score_v3_case
from .phase15_semantic_data import Case
from .phase15_semantic_evaluate import shape_id

ARCHIVE = "go-binomial"
MANIFEST = DATA / "documented-go-binomial-v3.json"
REPORT = DATA.parent / "reports" / "phase15-documented-go-binomial-v3.json"
EARLIER = (*V3_EXPOSURES, "documented-cyberchef-median-v3.json", "documented-llama-cpp-slice-v3.json",
           "documented-commons-numbers-fraction-v3.json")


def expected(args):
    n, k = args
    if not 0 <= k <= n:
        return 0
    counts = [1] + [0] * k
    for row in range(1, n + 1):
        for column in range(min(k, row), 0, -1):
            counts[column] += counts[column - 1]
    if counts[k] != comb(n, k):
        raise ValueError("Independent binomial formulas disagree")
    return counts[k]


def native(domain):
    go = os.getenv("INTENTFORGE_GO", "go")
    inputs = ",".join("{" + f"{n},{k}" + "}" for n, k in domain)
    boilerplate = '''package main
import ("fmt"; "math/big")
type Int = big.Int
var intOne = big.NewInt(1)
'''
    main = '''
func main() {
    for _, input := range [][2]int64{''' + inputs + '''} {
        fmt.Println(before(new(big.Int), input[0], input[1]))
        fmt.Println(after(new(big.Int), input[0], input[1]))
    }
}
'''
    methods = [
        (DATA / ARCHIVE / f"{name}.go.txt").read_text().replace(
            "func (z *Int) Binomial(", f"func {name}(z *Int, ", 1)
        for name in ("before", "after")
    ]
    with TemporaryDirectory(prefix="intentforge-go-binomial-") as directory:
        path = Path(directory) / "main.go"
        path.write_text(boilerplate + "\n".join(methods) + main)
        values = run([go, "run", str(path)], cwd=directory, check=True, capture_output=True, text=True, timeout=75)
    rows = tuple(map(int, values.stdout.splitlines()))
    return rows[::2], rows[1::2]


def replay():
    fixture, integrity = checked_manifest(MANIFEST, ARCHIVE, EARLIER)
    authored = {shape_id(code) for case in CASES for code in (case.before, case.reference)}
    if any(shape_id(fixture[key]) in authored for key in ("source", "reference")):
        raise ValueError("Structural overlap with the authored v3 set")
    freeze = sha256(V3_FREEZE.read_bytes()).hexdigest()
    if freeze != fixture["v3_freeze"]:
        raise ValueError("The pinned v3 freeze differs")
    domain = tuple(product(*(range(lo, hi + 1) for lo, hi in (fixture["range_n"], fixture["range_k"]))))
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions")
    old, fixed = native(domain)
    if fixed != tuple(map(expected, domain)):
        raise ValueError("Fixed Go results disagree with the independent reference")
    oracle = MiniCOracle()
    for key, outputs in (("source", old), ("reference", fixed)):
        vectors = tuple(Vector(arguments=args, expected=result) for args, result in zip(domain, outputs, strict=True))
        for offset in range(0, len(vectors), 8):
            batch = vectors[offset:offset + 8]
            verdict = oracle.verify(fixture[key], fixture["entry"], batch, ExecutionLimits())
            if len(verdict.observations) != len(batch) or verdict.status != Status.MATCHES_SUPPLIED_TESTS:
                raise ValueError(f"Mini-C adaptation differs at {key} batch {offset}")
    changed = {args for args, before, after in zip(domain, old, fixed, strict=True) if before != after}
    if not (changed.intersection(supplied) and changed.intersection(held)):
        raise ValueError("Each partition needs an upstream mismatch")
    case = Case(fixture["family"], fixture["partition"], fixture["source"], fixture["reference"],
                supplied, held, fixture["entry"])
    return {"schema_version": 1, "repository": fixture["repository"], "partition": fixture["partition"],
            "manifest_sha256": integrity, "authored_freeze_sha256": freeze,
            "denominators": {"documented_defects": 1, "clean_controls": 1, "projects": 1, "families": 1},
            "fidelity": {"tested_pairs": len(domain), "changed_pairs": len(changed),
                         "changed_supplied": len(changed.intersection(supplied)),
                         "changed_held": len(changed.intersection(held)), "supplied": len(supplied), "held": len(held)},
            "promotion": "sample_below_preregistered_threshold", "rows": score_v3_case(oracle, case, expected)}


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check", action="store_true")
    report = replay()
    if cli.parse_args().check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("The frozen Go binomial replay differs.")
        print("Phase 15 documented Go binomial extension reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
