"""Replay the initial CPython tiering countdowns against frozen semantic V2."""
import argparse
from hashlib import sha256
from itertools import product
import json
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

from ai.behavior_oracle import Vector
from vm.behavioral_executor import MiniCOracle

from .phase15_extension import DATA, checked_manifest, compare
from .phase15_fresh_case import V3_EXPOSURES, verify_adaptation
from .phase15_paired_review import COHORTS
from .phase15_semantic_data import Case

ARCHIVE = "cpython-tier-thresholds"
MANIFEST = DATA / "documented-cpython-tier-thresholds-v2.json"
REPORT = DATA.parent / "reports" / "phase15-documented-cpython-tier-thresholds-v2.json"
V2_FREEZE = DATA.parent / "reports" / "phase15-semantic-development-v2.json"


def native(side, domain):
    inputs = ",".join("{" + f"{site},{budget}" + "}" for site, budget in domain)
    driver = '''
#include <stdio.h>
#define Py_BUILD_CORE 1
#include "counter.h"

static int first_trigger(int site, int budget) {
    _Py_BackoffCounter counter = site == 1 ? initial_temperature_backoff_counter()
                                         : initial_jump_backoff_counter();
    for (int event = 1; event <= budget; ++event) {
        if (backoff_counter_triggers(counter)) return event;
        counter = advance_backoff_counter(counter);
    }
    return 0;
}

int main(void) {
    int inputs[][2] = {''' + inputs + '''};
    for (size_t i = 0; i < sizeof inputs / sizeof inputs[0]; ++i) {
        printf("%d\\n", first_trigger(inputs[i][0], inputs[i][1]));
    }
}
'''
    with TemporaryDirectory(prefix="intentforge-cpython-counter-") as directory:
        root = Path(directory)
        source, binary = root / "replay.c", root / "replay"
        (root / "counter.h").write_bytes((DATA / ARCHIVE / f"{side}.h.txt").read_bytes())
        source.write_text(driver)
        run(["cc", "-std=c17", str(source), "-o", str(binary)], cwd=root, check=True, timeout=30)
        output = run([str(binary)], check=True, capture_output=True, text=True, timeout=5)
    return tuple(map(int, output.stdout.splitlines()))


def expected(args):
    site, budget = args
    predicted = 2 ** (4 + site * 2)
    return predicted if budget >= predicted else 0


def replay():
    earlier = {*V3_EXPOSURES, *(f"{name}.json" for stages in COHORTS.values()
                              for name in stages if name != MANIFEST.stem)}
    fixture, digest = checked_manifest(MANIFEST, ARCHIVE, sorted(earlier))
    freeze = sha256(V2_FREEZE.read_bytes()).hexdigest()
    if freeze != fixture["v2_freeze"]:
        raise ValueError("The pinned V2 freeze differs")
    domain = tuple(product(*(range(first, last + 1) for first, last in fixture["ranges"])))
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions")
    before, after = (native(side, domain) for side in ("before", "after"))
    if after != tuple(map(expected, domain)):
        raise ValueError("Fixed CPython countdowns differ from the documented backoff schedules")
    oracle = MiniCOracle()
    changed = verify_adaptation(oracle, fixture, domain, (before, after))
    if not (changed.intersection(supplied) and changed.intersection(held)):
        raise ValueError("Each partition needs an upstream mismatch")
    case = Case(fixture["family"], fixture["partition"], fixture["source"], fixture["reference"],
                supplied, held, fixture["entry"])
    supplied_vectors, held_vectors = (
        tuple(Vector(arguments=args, expected=expected(args)) for args in partition)
        for partition in (supplied, held)
    )
    return {"schema_version": 1, "repository": fixture["repository"], "partition": fixture["partition"],
            "manifest_sha256": digest, "authored_freeze_sha256": freeze,
            "denominators": {"documented_defects": 1, "clean_controls": 1, "projects": 1, "families": 1},
            "fidelity": {"tested_pairs": len(domain), "changed_pairs": len(changed),
                         "changed_supplied": len(changed.intersection(supplied)),
                         "changed_held": len(changed.intersection(held)), "supplied": len(supplied), "held": len(held)},
            "promotion": "sample_below_preregistered_threshold",
            "rows": compare(oracle, case, supplied_vectors, held_vectors)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    report = replay()
    if parser.parse_args().check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("The frozen CPython tier thresholds replay differs.")
        print("Phase 15 documented CPython countdown replay reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
