"""Replay SecondOrderRicci's signed parity in the frozen V4 independent cohort."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

from vm.behavioral_executor import MiniCOracle

from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import V3_EXPOSURES, verify_adaptation
from .phase15_paired_review import COHORTS
from .phase15_semantic_data import Case
from .phase15_v4_independent import score

ARCHIVE = "ricci-signed-parity"
MANIFEST = DATA / "documented-ricci-signed-parity-v4.json"
REPORT = DATA.parent / "reports" / "phase15-documented-ricci-signed-parity-v4.json"


def native(first, last):
    archive = DATA / ARCHIVE
    sources = [
        (archive / f"{side}.cc.txt").read_text().replace("bool isOdd(", f"bool {side}(", 1)
        for side in ("before", "after")
    ]
    driver = f'''
int main() {{
    for (int value = {first}; value <= {last}; ++value) {{
        std::cout << before(value) << '\\n' << after(value) << '\\n';
    }}
}}
'''
    with TemporaryDirectory(prefix="intentforge-ricci-") as directory:
        root = Path(directory)
        source = root / "parity.cc"
        binary = root / "parity"
        source.write_text("#include <iostream>\n" + "\n".join(sources) + driver)
        run(["c++", "-std=c++17", str(source), "-o", str(binary)], cwd=root,
            check=True, capture_output=True, text=True, timeout=30)
        rows = run([str(binary)], check=True, capture_output=True, text=True, timeout=5)
    values = tuple(line == "1" for line in rows.stdout.splitlines())
    return values[::2], values[1::2]


def expected(args):
    value, = args
    return (value // 2) * 2 != value


def replay():
    peers = {*V3_EXPOSURES, *(f"{stem}.json" for cohort in COHORTS.values() for stem in cohort),
             "documented-itertools-pad-v4.json"}
    fixture, digest = checked_manifest(MANIFEST, ARCHIVE, sorted(peers))
    freeze = (DATA / "bounded-v4-freeze.json").read_bytes()
    if sha256(freeze).hexdigest() != fixture["v4_freeze"]:
        raise ValueError("The pinned V4 freeze differs")
    first, last = fixture["range"]
    domain = tuple((value,) for value in range(first, last + 1))
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions")
    before, after = native(first, last)
    if after != tuple(map(expected, domain)):
        raise ValueError("Fixed native parity disagrees with the independent quotient reference")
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
            raise SystemExit("The frozen V4 Ricci parity replay differs.")
        print("Phase 15 frozen V4 Ricci parity replay reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
