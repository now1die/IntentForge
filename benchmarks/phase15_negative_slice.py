"""Replay the documented negative slice bounds defect on a fixed Mini-C domain."""
import argparse
from hashlib import sha256
from itertools import product
import json
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from vm.behavioral_executor import MiniCOracle

from .phase15_contractual_data import CASES
from .phase15_contractual_evaluate import REPORT as V3_FREEZE
from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import V3_EXPOSURES, score_v3_case
from .phase15_semantic_data import Case
from .phase15_semantic_evaluate import shape_id

MANIFEST = DATA / "documented-llama-cpp-slice-v3.json"
REPORT = DATA.parent / "reports" / "phase15-documented-llama-cpp-slice-v3.json"
EARLIER = (*V3_EXPOSURES, "documented-cyberchef-median-v3.json")
VALUES = (1, 2, 3, 4, 5, 6)


def expected(args):
    start, stop, step = args
    selected = VALUES[slice(start, stop, step)]
    positions = range(*slice(start, stop, step).indices(len(VALUES)))
    if tuple(VALUES[index] for index in positions) != selected:
        raise ValueError("Slice reference disagrees with its normalized indices")
    return int("".join(map(str, selected)) or "0")


def native(path, cases):
    # Compile the reviewed template with a fixed input and explicit coordinates.
    driver = """
int main() {
    const std::vector<int> values{1,2,3,4,5,6};
    int64_t start, stop, step;
    while (std::cin >> start >> stop >> step) {
        int encoded = 0;
        for (int value : slice(values, start, stop, step)) {
            encoded = encoded * 10 + value;
        }
        std::cout << encoded << '\\n';
    }
}
"""
    includes = "#include <algorithm>\n#include <cstdint>\n#include <iostream>\n#include <vector>\n"
    vectors = "\n".join(" ".join(map(str, row)) for row in cases) + "\n"
    with TemporaryDirectory(prefix="intentforge-slice-") as directory:
        source = Path(directory) / "slice.cpp"
        binary = Path(directory) / "slice"
        source.write_text(includes + path.read_text() + driver)
        run(["g++", "-std=c++17", str(source), "-o", str(binary)], check=True, capture_output=True, timeout=15)
        result = run([str(binary)], input=vectors, check=True, capture_output=True, text=True, timeout=5)
    return tuple(map(int, result.stdout.splitlines()))


def replay():
    fixture, integrity = checked_manifest(MANIFEST, "llama-cpp-slice", EARLIER)
    authored = {shape_id(source) for case in CASES for source in (case.before, case.reference)}
    if any(shape_id(fixture[key]) in authored for key in ("source", "reference")):
        raise ValueError("Structural overlap with the authored v3 data")
    freeze = sha256(V3_FREEZE.read_bytes()).hexdigest()
    if freeze != fixture["v3_freeze"]:
        raise ValueError("The v3 freeze does not match the pinned fixture")
    domain = tuple(product(fixture["starts"], fixture["stops"], fixture["steps"]))
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions")
    oracle = MiniCOracle()
    old, fixed = (native(DATA / "llama-cpp-slice" / (key + ".cpp.txt"), domain) for key in ("before", "after"))
    if fixed != tuple(map(expected, domain)):
        raise ValueError("Fixed native slices disagree with the Python reference")
    for key, outputs in (("source", old), ("reference", fixed)):
        for i in range(0, len(domain), 8):
            batch = tuple(Vector(arguments=args, expected=value) for args, value in
                          zip(domain[i:i+8], outputs[i:i+8], strict=True))
            verdict = oracle.verify(fixture[key], fixture["entry"], batch, ExecutionLimits())
            if len(verdict.observations) != len(batch) or verdict.status != Status.MATCHES_SUPPLIED_TESTS:
                raise ValueError(f"Mini-C adaptation differs from upstream in {key} at batch {i}")
    changed = {args for args, a, b in zip(domain, old, fixed, strict=True) if a != b}
    if not (changed.intersection(supplied) and changed.intersection(held)):
        raise ValueError("Each partition needs a documented mismatch")
    case = Case(fixture["family"], fixture["partition"], fixture["source"], fixture["reference"],
                supplied, held, fixture["entry"])
    return {"schema_version": 1, "repository": fixture["repository"], "partition": fixture["partition"],
            "manifest_sha256": integrity, "authored_freeze_sha256": freeze,
            "denominators": {"documented_defects": 1, "clean_controls": 1, "projects": 1, "families": 1},
            "fidelity": {"tested_triples": len(domain), "changed_triples": len(changed),
                         "changed_supplied": len(changed.intersection(supplied)), "changed_held": len(changed.intersection(held)),
                         "supplied": len(supplied), "held": len(held)},
            "promotion": "sample_below_preregistered_threshold",
            "rows": score_v3_case(oracle, case, expected)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    result = replay()
    if parser.parse_args().check:
        if result != json.loads(REPORT.read_text()):
            raise SystemExit("The frozen negative slice replay differs.")
        print("Phase 15 documented negative slice extension reproduced.")
    else:
        print(json.dumps(result, indent=2, sort_keys=True))
