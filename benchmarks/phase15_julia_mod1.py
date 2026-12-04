"""Replay the documented Julia one-based modulo defect on small signed inputs."""
import argparse
from hashlib import sha256
from itertools import product
import json
import os
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

from vm.behavioral_executor import MiniCOracle

from .phase15_contractual_data import CASES
from .phase15_contractual_evaluate import REPORT as V3_FREEZE
from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import V3_EXPOSURES, score_v3_case, verify_adaptation
from .phase15_semantic_data import Case
from .phase15_semantic_evaluate import shape_id

ARCHIVE = "julia-mod1"
MANIFEST = DATA / "documented-julia-mod1-v3.json"
REPORT = DATA.parent / "reports" / "phase15-documented-julia-mod1-v3.json"
EARLIER = (*V3_EXPOSURES, "documented-cyberchef-median-v3.json", "documented-llama-cpp-slice-v3.json",
           "documented-commons-numbers-fraction-v3.json", "documented-go-binomial-v3.json",
           "documented-itertools-pad-v4.json")


def expected(args):
    x, y = args
    remainder = x % y or y
    choices = range(1, y + 1) if y > 0 else range(y, 0)
    unique, = [value for value in choices if (x - value) % abs(y) == 0]
    if remainder != unique:
        raise ValueError("Independent modulo references disagree")
    return remainder


def native(domain):
    julia = os.getenv("INTENTFORGE_JULIA", "julia")
    functions = [(DATA / ARCHIVE / f"{name}.jl.txt").read_text().replace("mod1(", f"{name}(", 1)
                 .replace("@_inline_meta; ", "") for name in ("before", "after")]
    pairs = ",".join(f"({x},{y})" for x, y in domain)
    code = "\n".join(functions) + f"""
for (x, y) in [{pairs}]
    println(before(x, y))
    println(after(x, y))
end
"""
    with TemporaryDirectory(prefix="intentforge-mod1-") as directory:
        path = Path(directory) / "replay.jl"
        path.write_text(code)
        result = run([julia, "--startup-file=no", "--history-file=no", str(path)], cwd=directory,
                     check=True, capture_output=True, text=True, timeout=60)
    values = tuple(map(int, result.stdout.splitlines()))
    return values[::2], values[1::2]


def replay():
    fixture, integrity = checked_manifest(MANIFEST, ARCHIVE, EARLIER)
    authored = {shape_id(code) for case in CASES for code in (case.before, case.reference)}
    peers = [json.loads((DATA / name).read_text()) for name in EARLIER]
    if any(fixture["repository"] == row.get("repository") or fixture["family"] == row.get("family") for row in peers):
        raise ValueError("Independent case overlaps an exposed repository or family")
    if any(shape_id(fixture[key]) in authored for key in ("source", "reference")):
        raise ValueError("Structural overlap with the authored groups")
    freeze = sha256(V3_FREEZE.read_bytes()).hexdigest()
    if freeze != fixture["v3_freeze"]:
        raise ValueError("The pinned v3 freeze differs")
    domain = tuple(product(fixture["operands"], fixture["divisors"]))
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions")
    old, fixed = native(domain)
    if fixed != tuple(map(expected, domain)):
        raise ValueError("Fixed native results disagree with the independent reference")
    oracle = MiniCOracle()
    changed = verify_adaptation(oracle, fixture, domain, (old, fixed))
    if not (changed.intersection(supplied) and changed.intersection(held)):
        raise ValueError("Each partition needs an upstream mismatch")
    case = Case(fixture["family"], fixture["partition"], fixture["source"], fixture["reference"],
                supplied, held, fixture["entry"])
    return {"schema_version": 1, "repository": fixture["repository"], "partition": fixture["partition"],
            "manifest_sha256": integrity, "authored_freeze_sha256": freeze,
            "denominators": {"documented_defects": 1, "clean_controls": 1, "projects": 1, "families": 1},
            "fidelity": {"tested_pairs": len(domain), "changed_pairs": len(changed),
                         "changed_supplied": len(changed.intersection(supplied)), "changed_held": len(changed.intersection(held)),
                         "supplied": len(supplied), "held": len(held)},
            "promotion": "sample_below_preregistered_threshold", "rows": score_v3_case(oracle, case, expected)}


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check", action="store_true")
    report = replay()
    if cli.parse_args().check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("The frozen Julia modulo replay differs.")
        print("Phase 15 documented Julia modulo extension reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
