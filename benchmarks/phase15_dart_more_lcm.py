"""Replay the documented dart-more signed LCM on the existing frozen V3 profile."""
import argparse
from hashlib import sha256
from itertools import product
import json
from math import lcm
import os
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

from vm.behavioral_executor import MiniCOracle

from .phase15_contractual_evaluate import REPORT as V3_FREEZE
from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import V3_EXPOSURES, score_v3_case, verify_adaptation
from .phase15_paired_review import COHORTS
from .phase15_semantic_data import Case

ARCHIVE = "dart-more-lcm"
MANIFEST = DATA / "documented-dart-more-lcm-v3.json"
REPORT = DATA.parent / "reports" / "phase15-documented-dart-more-lcm-v3.json"


def native(domain):
    arch = DATA / ARCHIVE
    methods = [(arch / f"{side}.dart.txt").read_text().replace("LcmIntegerExtension", name, 1)
               for side, name in (("before", "BeforeLcm"), ("after", "AfterLcm"))]
    inputs = ",".join(f"({left},{right})" for left, right in domain)
    driver = '''
void main() {
  for (final (left, right) in <(int, int)>[''' + inputs + ''']) {
    print(BeforeLcm(left).lcm(right));
    print(AfterLcm(left).lcm(right));
  }
}
'''
    with TemporaryDirectory(prefix="intentforge-dart-lcm-") as directory:
        path = Path(directory) / "lcm.dart"
        path.write_text("\n".join(methods) + driver)
        runtime = os.getenv("INTENTFORGE_DART", "dart")
        result = run([runtime, "--disable-dart-dev", str(path)], cwd=directory, check=True, capture_output=True, text=True, timeout=60)
    values = tuple(map(int, result.stdout.splitlines()))
    return values[::2], values[1::2]


def expected(args):
    return lcm(*args)


def replay():
    earlier = {*V3_EXPOSURES, *(f"{stem}.json" for stem in COHORTS["contractual-v3"] if stem != MANIFEST.stem)}
    fixture, digest = checked_manifest(MANIFEST, ARCHIVE, sorted(earlier))
    freeze = sha256(V3_FREEZE.read_bytes()).hexdigest()
    if freeze != fixture["v3_freeze"]:
        raise ValueError("The pinned V3 freeze differs")
    first, last = fixture["range"]
    domain = tuple(args for args in product(range(first, last + 1), repeat=2) if args != (0, 0))
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions")
    before, after = native(domain)
    if after != tuple(map(expected, domain)):
        raise ValueError("Fixed dart-more results disagree with the independent LCM")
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
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    report = replay()
    if parser.parse_args().check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("The frozen dart-more LCM replay differs.")
        print("Phase 15 frozen dart-more LCM replay reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
