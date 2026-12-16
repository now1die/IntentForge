"""Replay a pinned, previously unseen MicroPython modular clock defect."""
import argparse
from ctypes import c_int32
from hashlib import sha256
from itertools import product
import json
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_context import Example, Requirement
from ai.intention_phase15_contractual import experiment_contractual
from ai.intention_phase15_semantic import experiment_semantic
from vm.behavioral_executor import MiniCOracle

from .phase15_contractual_data import CASES
from .phase15_contractual_evaluate import REPORT as FREEZE
from .phase15_evaluate import shipped
from .phase15_extension import DATA, checked_manifest
from .phase15_semantic_data import Case
from .phase15_semantic_evaluate import metrics, outcomes, shape_id

MANIFEST = DATA / "documented-tick-difference-v3.json"
REPORT = DATA.parent / "reports" / "phase15-documented-tick-difference-v3.json"
UNIT = 65536


def native(path, ticks):
    implementation = path.read_text()
    call = "TICKS_DIFF(later, earlier)" if path.name == "before.c.txt" else "ticks_diff(later, earlier)"
    # Only the reviewed arithmetic definitions are archived and compiled.
    source = f"""#include <stdint.h>
#include <inttypes.h>
#include <stdio.h>
{implementation}
static const uint32_t values[] = {{ {', '.join(map(str, ticks))} }};
int main(void) {{
    for (size_t i = 0; i < sizeof(values) / sizeof(values[0]); ++i) {{
        for (size_t j = 0; j < sizeof(values) / sizeof(values[0]); ++j) {{
            uint32_t later = values[i] * UINT32_C({UNIT});
            uint32_t earlier = values[j] * UINT32_C({UNIT});
            printf("%" PRId32 "\\n", {call});
        }}
    }}
    return 0;
}}
"""
    with TemporaryDirectory(prefix="intentforge-clock-") as directory:
        fixture = Path(directory) / "clock.c"
        executable = Path(directory) / "clock"
        fixture.write_text(source)
        run(["cc", "-std=c17", "-Wall", "-Wextra", "-Werror", str(fixture), "-o", str(executable)],
            cwd=directory, check=True, capture_output=True, timeout=15)
        result = run([str(executable)], cwd=directory, check=True, capture_output=True, text=True, timeout=5)
    labels = [int(row) for row in result.stdout.splitlines()]
    if len(labels) != len(ticks)**2 or any(value % UNIT for value in labels):
        raise ValueError("Native results do not have the declared scale or domain")
    return tuple(value // UNIT for value in labels)


def wanted(later, earlier):
    forward = (later - earlier) % UNIT
    clock = forward if forward < UNIT // 2 else forward - UNIT
    signed = c_int32((later - earlier) * UNIT).value // UNIT
    if clock != signed:
        raise ValueError(f"The two clock references disagree at {(later, earlier)}")
    return clock


def run_replay():
    record, manifest_hash = checked_manifest(
        MANIFEST, "micropython", ("manifest-v1.json", "documented-v1.json", "documented-extension-v2.json",
                                "documented-prime-cache-v2.json", "documented-bit-width-v2.json"),
    )
    authored = {shape_id(source) for case in CASES for source in (case.before, case.reference)}
    if any(shape_id(record[field]) in authored for field in ("source", "reference")):
        raise ValueError("Structural overlap with v3 development or selection")
    ticks = record["declared_tick_units"]
    domain = tuple(product(ticks, repeat=2))
    supplied, held = (tuple(map(tuple, record[field])) for field in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions for the declared domain")
    expected = tuple(wanted(*args) for args in domain)
    archive = DATA / "micropython"
    oracle = MiniCOracle()
    changed = set()
    for revision, field in (("before", "source"), ("after", "reference")):
        native_results = native(archive / f"{revision}.c.txt", ticks)
        for offset in range(0, len(domain), 8):
            batch = tuple(Vector(arguments=args, expected=result)
                          for args, result in zip(domain[offset:offset+8], native_results[offset:offset+8], strict=True))
            check = oracle.verify(record[field], record["entry"], batch, ExecutionLimits())
            if len(check.observations) != len(batch) or check.status != Status.MATCHES_SUPPLIED_TESTS:
                raise ValueError(f"Native and Mini-C outputs diverge in {revision} batch {offset}")
        if revision == "after" and native_results != expected:
            raise ValueError("The fixed native variant disagrees with the two clock references")
        if revision == "before":
            changed.update(args for args, old, new in zip(domain, native_results, expected, strict=True) if old != new)
    if not (changed.intersection(supplied) and changed.intersection(held)):
        raise ValueError("Each evidence partition must expose the documented difference")

    case = Case(record["family"], record["partition"], record["source"], record["reference"], supplied, held, record["entry"])
    supplied_vectors = tuple(Vector(arguments=args, expected=wanted(*args)) for args in supplied)
    held_vectors = tuple(Vector(arguments=args, expected=wanted(*args)) for args in held)
    rows = []
    for cohort, source in (("documented-defects", case.before), ("correct-controls", case.reference)):
        actual = oracle.verify(source, case.entry, supplied_vectors, ExecutionLimits()).status
        for mode, offered in (("examples", supplied_vectors), ("code_only", ())):
            examples = tuple(Example(vector.arguments, vector.expected) for vector in offered)
            requirements = Requirement(examples=examples) if examples else None
            v3 = experiment_contractual(source, case.entry, requirements)
            v2 = experiment_semantic(source, case.entry, examples)
            pools = {"contractual-v3": v3["candidates"], "semantic-v2": v2["candidates"],
                     "shipped-13": shipped(source, case.entry, examples, mode)}
            results = {name: outcomes(oracle, pool, case, offered, held_vectors) for name, pool in pools.items()}
            rows.append({
                "cohort": cohort, "mode": mode, "original_supplied": actual.value,
                "status": {"contractual-v3": v3["status"], "semantic-v2": v2["status"]},
                "outcomes": results, "profiles": {name: metrics(pool, cohort == "correct-controls", guided=bool(offered))
                                                    for name, pool in results.items()},
            })
    return {
        "schema_version": 1, "partition": case.partition, "repository": record["repository"],
        "manifest_sha256": manifest_hash, "authored_freeze_sha256": sha256(FREEZE.read_bytes()).hexdigest(),
        "denominators": {"projects": 1, "families": 1, "documented_defects": 1, "clean_controls": 1},
        "fidelity": {"tested_pairs": len(domain), "changed_pairs": len(changed),
                     "supplied": len(supplied), "held_out": len(held),
                     "changed_supplied": len(changed.intersection(supplied)), "changed_held_out": len(changed.intersection(held))},
        "promotion": "sample_below_preregistered_threshold", "rows": rows,
    }


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check", action="store_true")
    result = run_replay()
    if cli.parse_args().check:
        assert result == json.loads(REPORT.read_text())
        print("Phase 15 MicroPython documented extension reproduced.")
    else:
        print(json.dumps(result, indent=2, sort_keys=True))
