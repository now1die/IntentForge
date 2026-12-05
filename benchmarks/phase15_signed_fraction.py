"""Replay the pinned Apache Commons Numbers signed rational comparison fix."""
import argparse
from fractions import Fraction
from hashlib import sha256
from itertools import product
import json
from math import gcd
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

ARCHIVE = "commons-numbers-fraction"
MANIFEST = DATA / "documented-commons-numbers-fraction-v3.json"
REPORT = DATA.parent / "reports" / "phase15-documented-commons-numbers-fraction-v3.json"
EARLIER = (*V3_EXPOSURES, "documented-cyberchef-median-v3.json", "documented-llama-cpp-slice-v3.json")


def expected(args):
    numerator, right_num, right_den = args
    left, right = Fraction(numerator, 3), Fraction(right_num, right_den)
    result = (left > right) - (left < right)
    cross_difference = numerator * right_den - 3 * right_num
    if result != (cross_difference > 0) - (cross_difference < 0):
        raise ValueError("The independent rational comparisons disagree")
    return result


def native(path, domain):
    # The reviewed method operates on the two stored, reduced fraction fields.
    rows = ",".join("{" + ",".join(map(str, args)) + "}" for args in domain)
    source = """
class Fraction {
    private final int numerator;
    private final int denominator;
    Fraction(int numerator, int denominator) {
        this.numerator = numerator;
        this.denominator = denominator;
    }
    public static void main(String[] args) {
        int[][] inputs = {""" + rows + """};
        for (int[] input : inputs) {
            System.out.println(new Fraction(input[0], 3).compareTo(new Fraction(input[1], input[2])));
        }
    }
""" + path.read_text() + "}\n"
    with TemporaryDirectory(prefix="intentforge-fraction-") as directory:
        main = Path(directory) / "Fraction.java"
        main.write_text(source)
        result = run(["java", str(main)], check=True, capture_output=True, text=True, timeout=25)
    return tuple(map(int, result.stdout.splitlines()))


def replay():
    fixture, integrity = checked_manifest(MANIFEST, ARCHIVE, EARLIER)
    authored = {shape_id(code) for case in CASES for code in (case.before, case.reference)}
    if any(shape_id(fixture[key]) in authored for key in ("source", "reference")):
        raise ValueError("Structural overlap with the authored v3 set")
    freeze = sha256(V3_FREEZE.read_bytes()).hexdigest()
    if freeze != fixture["v3_freeze"]:
        raise ValueError("The pinned v3 freeze differs")
    domain = tuple(row for row in product(fixture["left_numerators"], fixture["right_numerators"],
                                          fixture["right_denominators"])
                   if gcd(row[0], 3) == gcd(row[1], row[2]) == 1)
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions")
    oracle = MiniCOracle()
    old, fixed = (native(DATA / ARCHIVE / f"{name}.java.txt", domain) for name in ("before", "after"))
    if fixed != tuple(map(expected, domain)):
        raise ValueError("The fixed Java result differs from the independent reference")
    for key, native_outputs in (("source", old), ("reference", fixed)):
        vectors = tuple(Vector(arguments=args, expected=result)
                        for args, result in zip(domain, native_outputs, strict=True))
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
            "fidelity": {"tested_triples": len(domain), "changed_triples": len(changed),
                         "changed_supplied": len(changed.intersection(supplied)),
                         "changed_held": len(changed.intersection(held)),
                         "supplied": len(supplied), "held": len(held)},
            "promotion": "sample_below_preregistered_threshold", "rows": score_v3_case(oracle, case, expected)}


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check", action="store_true")
    report = replay()
    if cli.parse_args().check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("The signed Fraction replay differs.")
        print("Phase 15 documented signed Fraction extension reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
