"""Replay the pinned etxt selection group, preserving native fault observations."""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from vm.behavioral_executor import MiniCOracle

from .phase15_extension import DATA, checked_manifest
from .phase15_external_selection import score_candidates
from .phase15_screening import ARCHIVES, DEVELOPMENT_ARCHIVES
from .phase15_semantic_data import Case

ARCHIVE = "etxt-alignment"
STEM = f"external-selection-{ARCHIVE}"
REPORT = DATA.parent / "reports" / f"phase15-{STEM}-v1.json"
MEMBERS = ((32, 64, 128), (1, 3, 2, 9, 4, 8, 12))


def expected(args):
    axis, alignment = args
    members = MEMBERS[axis]
    return dict(zip(members, members[-1:] + members[:-1], strict=True))[alignment]


def native(side):
    go = os.getenv("INTENTFORGE_GO", "go")
    driver = r"""
func observe(values []Align, value Align) (out string) {
    defer func() {
        if v := recover(); v != nil {
            if fault, ok := v.(runtime.Error); ok && strings.Contains(fault.Error(), "index out of range") {
                out = "ARRAY_BOUNDS"
            } else { panic(v) }
        }
    }()
    return fmt.Sprint(prevAlign(values, value))
}
func main() {
    for axis, values := range [][]Align{horzAligns, vertAligns} {
        for _, value := range values {
            fmt.Printf("%d %d %s\n", axis, value, observe(values, value))
        }
    }
}
"""
    results = []
    with TemporaryDirectory(prefix="intentforge-etxt-") as directory:
        source = Path(directory) / "main.go"
        types = (DATA / ARCHIVE / f"{side}-align.go.txt").read_text()
        for example in ("aligns", "color_markup"):
            excerpt = (DATA / ARCHIVE / f"{side}-{example}.go.txt").read_text().replace("etxt.", "")
            source.write_text('package main\nimport ("fmt"; "runtime"; "strings")\n' + types + excerpt + driver)
            output = run([go, "run", str(source)], cwd=directory, check=True,
                         capture_output=True, text=True, timeout=75)
            rows = {}
            for line in output.stdout.splitlines():
                axis, alignment, value = line.split()
                key = (int(axis), int(alignment))
                if key in rows:
                    raise ValueError("Repeated alignment")
                rows[key] = value if value == "ARRAY_BOUNDS" else int(value)
            results.append(rows)
    aligns, markup = results
    if aligns != markup:
        raise ValueError("Sibling upstream examples disagree")
    return aligns


def verify():
    earlier = (ARCHIVES.keys() | DEVELOPMENT_ARCHIVES.keys()) - {STEM}
    fixture, digest = checked_manifest(DATA / f"{STEM}.json", ARCHIVE, [f"{name}.json" for name in sorted(earlier)])
    if (fixture["partition"] != "external-selection" or fixture["eligibility"] != "development_and_selection_only"
            or fixture["v4_freeze"] != sha256((DATA / "bounded-v4-freeze.json").read_bytes()).hexdigest()):
        raise ValueError("Selection partition or freeze differs")
    oracle = MiniCOracle()
    before, after = (native(side) for side in ("buggy", "fixed"))
    domain = {(axis, value) for axis, values in enumerate(MEMBERS) for value in values}
    if set(before) != domain or after != {args: expected(args) for args in domain}:
        raise ValueError("Native alignment domain or fixed outcomes differ")
    changed = {args for args in domain if before[args] != after[args]}
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or set(supplied + held) != domain or not changed.intersection(supplied) or not changed.intersection(held):
        raise ValueError("Alignment evidence must cover disjoint, affected partitions")
    for key, observations in (("source", before), ("reference", after)):
        for args, value in sorted(observations.items()):
            vector = Vector(arguments=args, expected=expected(args))
            result = oracle.verify(fixture[key], fixture["entry"], (vector,), ExecutionLimits())
            if value == "ARRAY_BOUNDS":
                issue = result.execution.issue if result.execution else None
                if result.status != Status.BEHAVIOR_UNKNOWN or issue is None or issue.code != value or result.observations:
                    raise ValueError("Mini-C bounds observation differs from native")
            elif result.status != Status.MATCHES_SUPPLIED_TESTS or result.observations[0].actual != value:
                raise ValueError("Mini-C alignment differs from native")
    case = Case(fixture["family"], fixture["partition"], fixture["source"], fixture["reference"],
                supplied, held, fixture["entry"])
    metadata = {"schema_version": 1, "cohort": fixture["partition"], "repository": fixture["repository"],
                "family": fixture["family"], "manifest_sha256": digest, "native_fidelity_pairs": len(domain),
                "changed_pairs": len(changed), "changed_supplied": len(changed.intersection(supplied)),
                "changed_held": len(changed.intersection(held))}
    return oracle, case, metadata


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--parity", action="store_true")
    args = parser.parse_args()
    oracle, case, report = verify()
    if not args.parity:
        rows = score_candidates(oracle, case, expected)
        report.update(rows=rows, top_candidate_labels=sum(bool(row["observations"]) for row in rows),
                      calibration="insufficient_independent_labels")
    if args.check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("The etxt selection report differs.")
        print("The etxt selection report reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
