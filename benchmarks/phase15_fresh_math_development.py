"""Evaluate the frozen development search on a fresh documented pagination case."""
import argparse
from itertools import product
import json
import math

from functools import partial

from ai.intention_math_development import experiment_mathematical as run_mathematical
from vm.behavioral_executor import MiniCOracle

from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import verify_adaptation
from .phase15_relational_math import compare
from .phase15_screening import ARCHIVES, DEVELOPMENT_ARCHIVES
from .phase15_semantic_data import Case

ARCHIVE = "xrayvision-page-count"
STEM = f"development-{ARCHIVE}"
experiment_mathematical = partial(run_mathematical, structural=False)

REPORT = DATA.parent / "reports" / f"phase15-{STEM}.json"


def expected(total, size):
    complete, remainder = divmod(total, size)
    return max(1, complete + bool(remainder))


def parity():
    peers = (ARCHIVES.keys() | DEVELOPMENT_ARCHIVES.keys()) - {STEM}
    manifest, digest = checked_manifest(DATA / f"{STEM}.json", ARCHIVE, [f"{key}.json" for key in sorted(peers)])
    if manifest["partition"] != "independent-development":
        raise ValueError("The pagination probe is development-only")
    domain = tuple(product(*(range(lo, hi + 1) for lo, hi in manifest["ranges"])))
    native = []
    for side in ("before", "after"):
        archive = DATA / ARCHIVE / f"{side}.py.txt"
        code = compile(archive.read_text(), str(archive), "eval")
        native.append(tuple(eval(code, {"int": int, "math": math},
                                 {"total": total, "PAGE_SIZE": size}) for total, size in domain))
    if native[1] != tuple(expected(*args) for args in domain):
        raise ValueError("Fixed native page counts disagree with the independent quotient and remainder oracle")
    oracle = MiniCOracle()
    changed = verify_adaptation(oracle, manifest, domain, native)
    supplied, held = (tuple(map(tuple, manifest[key])) for key in ("supplied", "held"))
    if (set(supplied) & set(held) or not set(supplied + held) <= set(domain)
            or not changed.intersection(supplied) or not changed.intersection(held)):
        raise ValueError("Pagination partitions need disjoint inputs and distinct affected rows")
    case = Case(manifest["family"], manifest["partition"], manifest["source"], manifest["reference"],
                supplied, held, manifest["entry"])
    return oracle, case, {"manifest_sha256": digest, "native_inputs": len(domain), "differing_inputs": len(changed)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--parity", action="store_true")
    args = parser.parse_args()
    oracle, case, report = parity()
    if not args.parity:
        report.update(compare(oracle, case, expected, experiment_mathematical))
    if args.check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("The fresh mathematical development report differs.")
        print("Fresh mathematical development report reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
