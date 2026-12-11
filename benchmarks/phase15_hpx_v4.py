"""Replay recorded native HPX observations against frozen V4 and shipped 13."""
import argparse
from hashlib import sha256
from itertools import combinations_with_replacement, product
import json

from vm.behavioral_executor import MiniCOracle

from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import verify_adaptation
from .phase15_screening import ARCHIVES, DEVELOPMENT_ARCHIVES
from .phase15_semantic_data import Case
from .phase15_v4_independent import score

ARCHIVE = "hpx-empty-any-of"
STEM = f"documented-{ARCHIVE}-v4"
REPORT = DATA.parent / "reports" / f"phase15-{STEM}.json"


def expected(args):
    first, last, cutoff = args
    return int(any(value > cutoff for value in range(first, last)))


def parity():
    peers = (ARCHIVES.keys() | DEVELOPMENT_ARCHIVES.keys()) - {STEM}
    fixture, digest = checked_manifest(DATA / f"{STEM}.json", ARCHIVE, [f"{peer}.json" for peer in sorted(peers)])
    freeze = (DATA / "bounded-v4-freeze.json").read_bytes()
    if fixture["v4_freeze"] != sha256(freeze).hexdigest() or fixture["partition"] != STEM:
        raise ValueError("V4 freeze or partition differs")
    limits = fixture["native_domains"]
    seeds, positions, cutoffs = (range(low, high + 1) for low, high in (limits[key] for key in ("seed", "position", "cutoff")))
    domain = tuple((seed, first, last, cutoff) for seed, (first, last), cutoff
                   in product(seeds, combinations_with_replacement(positions, 2), cutoffs))
    outputs = []
    expected_native = tuple(expected((first, last, cutoff - seed)) for seed, first, last, cutoff in domain)
    endpoint_oracle = tuple(int(first != last and seed + last - 1 > cutoff)
                            for seed, first, last, cutoff in domain)
    if expected_native != endpoint_oracle:
        raise ValueError("Independent HPX interval references disagree")
    for side in ("buggy", "fixed"):
        rows = json.loads((DATA / ARCHIVE / f"{side}-native.json").read_text())
        if tuple(tuple(row[:4]) for row in rows) != domain:
            raise ValueError("Native HPX input domain differs")
        observed = tuple(row[-1] for row in rows)
        appropriate = tuple(1 if side == "buggy" and first == last else value
                            for (_, first, last, _), value in zip(domain, expected_native, strict=True))
        if observed != appropriate:
            raise ValueError("Observed HPX result disagrees with the independent half-open interval oracle")
        outputs.append(tuple(row[-1] for row in rows if row[0] == 0))
    cases = tuple(args[1:] for args in domain if args[0] == 0)
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(cases):
        raise ValueError("Invalid HPX partitions")
    oracle = MiniCOracle()
    changed = verify_adaptation(oracle, fixture, cases, outputs)
    if not changed.intersection(supplied) or not changed.intersection(held):
        raise ValueError("Both partitions need an observed mismatch")
    case = Case(fixture["family"], STEM, fixture["source"], fixture["reference"], supplied, held, fixture["entry"])
    report = {"schema_version": 1, "repository": fixture["repository"], "partition": STEM,
              "configuration_revision": json.loads(freeze)["configuration_revision"], "manifest_sha256": digest,
              "denominators": {"documented_defects": 1, "clean_controls": 1, "projects": 1, "families": 1},
              "fidelity": {"native_pairs": len(domain), "tested_pairs": len(cases), "changed_pairs": len(changed),
                           "changed_supplied": len(changed.intersection(supplied)),
                           "changed_held": len(changed.intersection(held)), "supplied": len(supplied), "held": len(held)},
              "promotion": "sample_below_preregistered_threshold"}
    return oracle, case, report


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    mode = cli.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--parity", action="store_true")
    args = cli.parse_args()
    oracle, case, report = parity()
    if not args.parity:
        report["rows"] = score(oracle, case, expected)
    if args.check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("HPX V4 report differs.")
        print("HPX V4 report reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
