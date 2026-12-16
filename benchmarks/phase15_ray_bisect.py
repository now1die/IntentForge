"""Replay the first local Ray bisect scheduling round against frozen V3."""
import argparse
from fractions import Fraction
from hashlib import sha256
from itertools import product
import json
from math import ceil
from types import SimpleNamespace

from vm.behavioral_executor import MiniCOracle

from .phase15_contractual_evaluate import REPORT as V3_FREEZE
from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import V3_EXPOSURES, score_v3_case, verify_adaptation
from .phase15_paired_review import COHORTS
from .phase15_semantic_data import Case

ARCHIVE = "ray-bisect-indices"
MANIFEST = DATA / "documented-ray-bisect-indices-v3.json"
REPORT = DATA.parent / "reports" / "phase15-documented-ray-bisect-indices-v3.json"


class FirstRound(Exception):
    """Stop the pinned routine before the selected group could run."""


def native(side, domain):
    path = DATA / ARCHIVE / f"{side}.py.txt"

    def observe(_test, commits):
        raise FirstRound(sum(2 ** index for index in commits))

    env = {
        "Test": object, "List": list, "logger": SimpleNamespace(info=lambda _message: None),
        "_run_test": observe,
    }
    exec(compile(path.read_text(), str(path), "exec"), env)
    for length, concurrency in domain:
        try:
            env["_bisect"](None, list(range(length)), concurrency)
        except FirstRound as result:
            yield result.args[0]
        else:
            raise ValueError("The pinned bisect did not reach its first scheduling round")


def expected(args):
    length, concurrency = args
    scale = Fraction(concurrency + 1, length)
    mask = 0
    for index in range(1, length - 1):
        # Test for an integer position in this index's sampling interval.
        first = 1 if index == 1 else ceil(index * scale)
        end = concurrency + 1 if index == length - 2 else ceil((index + 1) * scale)
        if max(first, 1) < min(end, concurrency + 1):
            mask += 2 ** index
    return mask


def replay():
    prior = {*V3_EXPOSURES, *(f"{stem}.json" for stem in COHORTS["contractual-v3"] if stem != MANIFEST.stem)}
    fixture, digest = checked_manifest(MANIFEST, ARCHIVE, sorted(prior))
    freeze = sha256(V3_FREEZE.read_bytes()).hexdigest()
    if freeze != fixture["v3_freeze"]:
        raise ValueError("The pinned V3 freeze differs")
    domain = tuple(product(*(range(low, high + 1) for low, high in fixture["ranges"])))
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions")
    before, after = (tuple(native(side, domain)) for side in ("before", "after"))
    if after != tuple(map(expected, domain)):
        raise ValueError("Fixed native scheduling disagrees with the sampling interval reference")
    oracle = MiniCOracle()
    changed = verify_adaptation(oracle, fixture, domain, (before, after))
    if not (changed.intersection(supplied) and changed.intersection(held)):
        raise ValueError("Each partition needs an upstream mismatch")
    case = Case(fixture["family"], fixture["partition"], fixture["source"], fixture["reference"],
                supplied, held, fixture["entry"])
    return {"schema_version": 1, "repository": fixture["repository"], "partition": fixture["partition"],
            "manifest_sha256": digest, "authored_freeze_sha256": freeze,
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
            raise SystemExit("The frozen Ray bisect index replay differs.")
        print("Phase 15 documented Ray bisect replay reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
