"""Replay the pandas inclusive calendar-window endpoint defect."""
import argparse
from bisect import bisect_right
from datetime import date, datetime
from hashlib import sha256
from itertools import combinations_with_replacement
import json
from textwrap import dedent
from types import SimpleNamespace

import numpy as np

from vm.behavioral_executor import MiniCOracle

from .phase15_contractual_data import CASES
from .phase15_contractual_evaluate import REPORT as V3_FREEZE
from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import V3_EXPOSURES, score_v3_case, verify_adaptation
from .phase15_semantic_data import Case
from .phase15_semantic_evaluate import shape_id

ARCHIVE = "pandas-year-range"
MANIFEST = DATA / "documented-pandas-year-range-v3.json"
REPORT = DATA.parent / "reports" / "phase15-documented-pandas-year-range-v3.json"
EARLIER = (*V3_EXPOSURES, "documented-cyberchef-median-v3.json", "documented-llama-cpp-slice-v3.json",
           "documented-commons-numbers-fraction-v3.json", "documented-go-binomial-v3.json",
           "documented-julia-mod1-v3.json", "documented-itertools-pad-v4.json")
YEAR_END = date(2005, 12, 31).toordinal()


def expected(offsets):
    count = sum(offset <= 0 for offset in offsets)
    if count != bisect_right(offsets, 0):
        raise ValueError("Independent inclusive-window references disagree")
    return count


def native(domain, name):
    # The inspected upstream method uses the real NumPy insertion routines.
    # Whole-day ordinals preserve the order of the native timestamp domain.
    path = DATA / ARCHIVE / f"{name}.py.txt"
    context = {"datetime": datetime, "np": np, "to_timestamp": lambda value: SimpleNamespace(value=value.toordinal())}
    exec(compile(dedent(path.read_text()), str(path), "exec"), context)
    select = context["_partial_date_slice"]
    results = []
    for offsets in domain:
        whole_days = np.asarray([YEAR_END + x for x in offsets], dtype=np.int64)
        window = select(SimpleNamespace(asi8=whole_days), "year", date(2005, 1, 1))
        results.append(len(whole_days[window]))
    return tuple(results)


def replay():
    fixture, integrity = checked_manifest(MANIFEST, ARCHIVE, EARLIER)
    peers = [json.loads((DATA / name).read_text()) for name in EARLIER]
    if any(fixture["repository"] == row.get("repository") or fixture["family"] == row.get("family") for row in peers):
        raise ValueError("Independent case overlaps an exposed repository or family")
    authored = {shape_id(code) for case in CASES for code in (case.before, case.reference)}
    if any(shape_id(fixture[key]) in authored for key in ("source", "reference")):
        raise ValueError("Structural overlap with authored cases")
    freeze = sha256(V3_FREEZE.read_bytes()).hexdigest()
    if freeze != fixture["v3_freeze"]:
        raise ValueError("The v3 freeze does not match")
    lo, hi = fixture["offset_range"]
    domain = tuple(combinations_with_replacement(range(lo, hi + 1), 3))
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions")
    old, fixed = (native(domain, name) for name in ("before", "after"))
    if fixed != tuple(map(expected, domain)):
        raise ValueError("Fixed pandas outputs disagree with the independent reference")
    oracle = MiniCOracle()
    changed = verify_adaptation(oracle, fixture, domain, (old, fixed))
    if not (changed.intersection(supplied) and changed.intersection(held)):
        raise ValueError("Each partition needs an upstream mismatch")
    case = Case(fixture["family"], fixture["partition"], fixture["source"], fixture["reference"],
                supplied, held, fixture["entry"])
    return {"schema_version": 1, "repository": fixture["repository"], "partition": fixture["partition"],
            "manifest_sha256": integrity, "authored_freeze_sha256": freeze,
            "denominators": {"documented_defects": 1, "clean_controls": 1, "projects": 1, "families": 1},
            "fidelity": {"tested_triples": len(domain), "changed_triples": len(changed),
                         "changed_supplied": len(changed.intersection(supplied)), "changed_held": len(changed.intersection(held)),
                         "supplied": len(supplied), "held": len(held)},
            "promotion": "sample_below_preregistered_threshold", "rows": score_v3_case(oracle, case, expected)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    report = replay()
    if parser.parse_args().check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("The frozen pandas endpoint replay differs.")
        print("Phase 15 documented pandas endpoint extension reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
