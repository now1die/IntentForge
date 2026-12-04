"""Replay the pinned CyberChef median defect on a bounded three-integer domain."""
import argparse
from hashlib import sha256
from itertools import product
import json
from pathlib import Path
from statistics import median
from subprocess import run
from tempfile import TemporaryDirectory

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_context import Example, Requirement
from ai.intention_phase15_contractual import experiment_contractual
from vm.behavioral_executor import MiniCOracle

from .phase15_contractual_data import CASES
from .phase15_contractual_evaluate import REPORT as V3_FREEZE
from .phase15_evaluate import shipped
from .phase15_extension import DATA, checked_manifest
from .phase15_semantic_data import Case
from .phase15_semantic_evaluate import metrics, outcomes, shape_id

MANIFEST = DATA / "documented-cyberchef-median-v3.json"
REPORT = DATA.parent / "reports" / "phase15-documented-cyberchef-median-v3.json"
EARLIER = (
    "manifest-v1.json", "documented-v1.json", "documented-extension-v2.json",
    "documented-prime-cache-v2.json", "documented-bit-width-v2.json", "documented-tick-difference-v3.json",
)


def native(path, inputs):
    # The reviewed excerpt calls only the sorting comparator in this domain.
    # Wrapper values preserve BigNumber subtraction exactly for small integers.
    wrapper = """const inputs=JSON.parse(process.argv[2]);
const values = inputs.map(row => row.map(value => ({value, minus(other) { return value-other.value; }})));
console.log(JSON.stringify(values.map(row => median(row).value)));
"""
    with TemporaryDirectory(prefix="intentforge-median-") as directory:
        script = Path(directory) / "median.mjs"
        script.write_text(path.read_text() + wrapper)
        trial = run(["node", str(script), json.dumps(inputs)], check=True, capture_output=True, text=True, timeout=10)
    return tuple(json.loads(trial.stdout))


def expected(values):
    result = sorted(values)[1]
    if median(values) != result:
        raise ValueError("Median references disagree")
    return result


def replay():
    fixture, integrity = checked_manifest(MANIFEST, "cyberchef", EARLIER)
    authored = {shape_id(source) for case in CASES for source in (case.before, case.reference)}
    if any(shape_id(fixture[key]) in authored for key in ("source", "reference")):
        raise ValueError("Structural overlap with v3 authored cases")
    frozen_hash = sha256(V3_FREEZE.read_bytes()).hexdigest()
    if frozen_hash != fixture["v3_freeze"]:
        raise ValueError("The v3 freeze does not match the pinned cohort")
    inputs = tuple(product(fixture["domain_values"], repeat=3))
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(inputs):
        raise ValueError("Invalid evidence partitions")
    expected_values = tuple(map(expected, inputs))
    oracle = MiniCOracle()
    original, fixed = (native(DATA / "cyberchef" / (name + ".mjs.txt"), inputs) for name in ("before", "after"))
    if fixed != expected_values:
        raise ValueError("The fixed upstream excerpt disagrees with the median references")
    for key, observed in (("source", original), ("reference", fixed)):
        for start in range(0, len(inputs), 8):
            batch = tuple(Vector(arguments=args, expected=value) for args, value in zip(
                inputs[start:start+8], observed[start:start+8], strict=True
            ))
            verdict = oracle.verify(fixture[key], fixture["entry"], batch, ExecutionLimits())
            if len(verdict.observations) != len(batch) or verdict.status != Status.MATCHES_SUPPLIED_TESTS:
                raise ValueError(f"Adaptation differs from upstream in {key} at batch {start}")
    changed = {args for args, a, b in zip(inputs, original, fixed, strict=True) if a != b}
    if not changed.intersection(supplied) or not changed.intersection(held):
        raise ValueError("Both partitions must contain a documented mismatch")

    case = Case(fixture["family"], fixture["partition"], fixture["source"], fixture["reference"],
                supplied, held, fixture["entry"])
    supplied_vectors, held_vectors = (
        tuple(Vector(arguments=args, expected=expected(args)) for args in partition)
        for partition in (supplied, held)
    )
    rows = []
    for cohort, source in (("documented-defects", case.before), ("correct-controls", case.reference)):
        original_verdict = oracle.verify(source, case.entry, supplied_vectors, ExecutionLimits()).status
        for mode, offered in (("examples", supplied_vectors), ("code_only", ())):
            examples = tuple(Example(row.arguments, row.expected) for row in offered)
            experimental = experiment_contractual(source, case.entry, Requirement(examples=examples) if examples else None)
            pools = {"contractual-v3": experimental["candidates"],
                     "shipped-13": shipped(source, case.entry, examples, mode)}
            observed = {name: outcomes(oracle, pool, case, offered, held_vectors) for name, pool in pools.items()}
            rows.append({"cohort": cohort, "mode": mode, "original_supplied": original_verdict.value,
                         "status": {"contractual-v3": experimental["status"]}, "outcomes": observed,
                         "profiles": {name: metrics(pool, cohort == "correct-controls", guided=bool(offered))
                                      for name, pool in observed.items()}})
    return {"schema_version": 1, "repository": fixture["repository"], "partition": fixture["partition"],
            "manifest_sha256": integrity, "authored_freeze_sha256": frozen_hash,
            "denominators": {"documented_defects": 1, "clean_controls": 1, "projects": 1, "families": 1},
            "fidelity": {"tested_triples": len(inputs), "changed_triples": len(changed),
                         "changed_supplied": len(changed.intersection(supplied)), "changed_held": len(changed.intersection(held)),
                         "supplied": len(supplied), "held": len(held)},
            "promotion": "sample_below_preregistered_threshold", "rows": rows}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    result = replay()
    if parser.parse_args().check:
        if result != json.loads(REPORT.read_text()):
            raise SystemExit("The frozen median replay differs.")
        print("Phase 15 CyberChef median extension reproduced.")
    else:
        print(json.dumps(result, indent=2, sort_keys=True))
