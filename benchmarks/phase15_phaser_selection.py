"""Replay Phaser's integer selection on the independently frozen V4 configuration."""
import argparse
from hashlib import sha256
from itertools import product
import json
from subprocess import run

from vm.behavioral_executor import MiniCOracle

from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import verify_adaptation
from .phase15_screening import ARCHIVES
from .phase15_semantic_data import Case
from .phase15_v4_independent import score

ARCHIVE = "phaser-zero-selection"
MANIFEST = DATA / "documented-phaser-zero-selection-v4.json"
REPORT = DATA.parent / "reports" / "phase15-documented-phaser-zero-selection-v4.json"

DRIVER = """
for (const [base, start, draw] of domain) {
    Math.random = () => draw === 0 ? 0.25 : 0.75;
    const item = methods.getRandomItem([base, base + 1, base - 1], start, 2);
    console.log(item === null ? 99 : item);
}
"""

def native(side, domain):
    method = (DATA / ARCHIVE / f"{side}.js.txt").read_text()
    program = f"const domain = {json.dumps(domain)}; const methods = {{{method}}};" + DRIVER
    result = run(["node"], input=program, check=True, capture_output=True, text=True, timeout=5)
    return tuple(map(int, result.stdout.splitlines()))


def expected(args):
    base, start, draw = args
    positions = dict(enumerate((base, base + 1, base - 1)))
    return positions.get(start + draw, 99)


def replay():
    peers = [f"{stem}.json" for stem in ARCHIVES if stem != MANIFEST.stem]
    fixture, digest = checked_manifest(MANIFEST, ARCHIVE, sorted(peers))
    freeze = (DATA / "bounded-v4-freeze.json").read_bytes()
    if sha256(freeze).hexdigest() != fixture["v4_freeze"]:
        raise ValueError("The pinned V4 freeze differs")
    domain = tuple(product(*(range(low, high + 1) for low, high in fixture["ranges"])))
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions")
    before, after = (native(side, domain) for side in ("before", "after"))
    if after != tuple(map(expected, domain)):
        raise ValueError("Fixed native selection disagrees with the occupied-position reference")
    oracle = MiniCOracle()
    changed = verify_adaptation(oracle, fixture, domain, (before, after))
    if not (changed.intersection(supplied) and changed.intersection(held)):
        raise ValueError("Each partition needs an upstream mismatch")
    case = Case(fixture["family"], fixture["partition"], fixture["source"], fixture["reference"],
                supplied, held, fixture["entry"])
    return {"schema_version": 1, "repository": fixture["repository"], "partition": fixture["partition"],
            "configuration_revision": json.loads(freeze)["configuration_revision"], "manifest_sha256": digest,
            "denominators": {"documented_defects": 1, "clean_controls": 1, "projects": 1, "families": 1},
            "fidelity": {"tested_pairs": len(domain), "changed_pairs": len(changed),
                         "changed_supplied": len(changed.intersection(supplied)),
                         "changed_held": len(changed.intersection(held)), "supplied": len(supplied), "held": len(held)},
            "promotion": "sample_below_preregistered_threshold", "rows": score(oracle, case, expected)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    report = replay()
    if parser.parse_args().check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("The frozen V4 Phaser selection replay differs.")
        print("Phase 15 frozen V4 Phaser selection replay reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
