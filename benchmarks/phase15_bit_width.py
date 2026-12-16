"""Replay the pinned Boltons integer bit-width boundary."""
import argparse
import ast
from itertools import product
import json

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from vm.behavioral_executor import MiniCOracle

from .phase15_extension import DATA, checked_manifest, compare
from .phase15_semantic_data import Case

MANIFEST = DATA / "documented-bit-width-v2.json"
REPORT = DATA.parent / "reports" / "phase15-documented-bit-width-v2.json"


def native(path):
    module = ast.parse(path.read_text(), str(path))
    if len(module.body) != 1 or not isinstance(module.body[0], ast.ClassDef) or module.body[0].name != "Bits":
        raise ValueError("The archive must contain only the reviewed Bits constructor class")
    namespace = {}
    exec(compile(module, str(path), "exec"), namespace)
    return namespace["Bits"]


def expected(value, width):
    fits = value >= 0 and value.bit_length() <= width
    if fits != (value in range(1 << width)):
        raise ValueError(f"Independent interpretations differ for {(value, width)}")
    return fits


def accepts(bits, arguments):
    try:
        result = bits(*arguments)
    except ValueError:
        return False
    if (result.val, result.len) != arguments:
        raise ValueError(f"Upstream did not preserve the requested value and width for {arguments}")
    return True


def run_replay():
    archive = DATA / "boltons"
    record, manifest_hash = checked_manifest(
        MANIFEST, "boltons", ("manifest-v1.json", "documented-v1.json", "documented-extension-v2.json",
                             "documented-prime-cache-v2.json"),
    )
    minimum, maximum = record["declared_values"]
    domain = tuple(product(range(minimum, maximum + 1), record["declared_widths"]))
    supplied, held = (tuple(map(tuple, record[field])) for field in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions for the declared domain")
    truth = {arguments: expected(*arguments) for arguments in domain}
    oracle = MiniCOracle()
    changed = []
    for version, field in (("before", "source"), ("after", "reference")):
        bits = native(archive / f"{version}.py.txt")
        cases = []
        for arguments in domain:
            fits = accepts(bits, arguments)
            if version == "after" and fits != truth[arguments]:
                raise ValueError(f"Fixed upstream constructor disagrees with the reference for {arguments}")
            if version == "before" and fits != truth[arguments]:
                changed.append(arguments)
            cases.append(Vector(arguments=arguments, expected=fits))
        for offset in range(0, len(cases), 8):
            batch = tuple(cases[offset:offset + 8])
            result = oracle.verify(record[field], record["entry"], batch, ExecutionLimits())
            if result.status != Status.MATCHES_SUPPLIED_TESTS or len(result.observations) != len(batch):
                raise ValueError(f"Adaptation differs from upstream {version} at batch {offset}")
    if not (set(changed) & set(supplied) and set(changed) & set(held)):
        raise ValueError("Each evidence partition must expose the documented difference")

    case = Case(record["family"], record["partition"], record["source"], record["reference"],
                supplied, held, record["entry"])
    vectors = lambda inputs: tuple(Vector(arguments=row, expected=truth[row]) for row in inputs)
    return {
        "schema_version": 1, "partition": case.partition, "repository": record["repository"],
        "manifest_sha256": manifest_hash,
        "fidelity": {"value_and_width_pairs": len(domain), "changed_pairs": sorted(map(list, changed))},
        "denominators": {"projects": 1, "families": 1, "documented_defects": 1, "clean_controls": 1,
                         "supplied_per_case": len(supplied), "held_out_per_case": len(held)},
        "promotion": "sample_below_preregistered_threshold",
        "rows": compare(oracle, case, vectors(supplied), vectors(held)),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    result = run_replay()
    if parser.parse_args().check:
        assert result == json.loads(REPORT.read_text())
        print("Phase 15 Boltons documented extension reproduced.")
    else:
        print(json.dumps(result, indent=2, sort_keys=True))
