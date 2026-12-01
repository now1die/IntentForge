"""Replay the pinned SymPy nth-prime cache boundary on its declared domain."""
import argparse
import ast
from bisect import bisect_right
from hashlib import sha256
from itertools import product
import json
from math import isqrt

from ai.behavior_oracle import ExecutionLimits, Vector
from vm.behavioral_executor import MiniCOracle

from .phase15_extension import DATA, compare
from .phase15_semantic_data import Case
from .phase15_semantic_evaluate import guard_partitions, shape_id

MANIFEST = DATA / "documented-prime-cache-v2.json"
REPORT = DATA.parent / "reports" / "phase15-documented-prime-cache-v2.json"


def native(path):
    module = ast.parse(path.read_text(), str(path))
    if [type(node) for node in module.body] != [ast.ImportFrom, ast.FunctionDef, ast.ClassDef]:
        raise ValueError("The archive must contain only the reviewed array import, helper and class")
    namespace = {"xrange": range}
    exec(compile(module, str(path), "exec"), namespace)
    return namespace["Sieve"], namespace["_array"]


def trial_division(upper):
    return [value for value in range(2, upper + 1)
            if all(value % divisor for divisor in range(2, isqrt(value) + 1))]


def eratosthenes(upper):
    possible = set(range(2, upper + 1))
    for base in range(2, isqrt(upper) + 1):
        if base in possible:
            possible.difference_update(range(base * base, upper + 1, base))
    return sorted(possible)


def expected(primes, count, rank):
    while count < rank:
        count = bisect_right(primes, primes[count - 1] * 3 // 2)
    return count * 100 + primes[rank - 1]


def read_native(sieve_type, array, primes, arguments):
    count, rank = arguments
    sieve = sieve_type()
    sieve._list = array("l", sieve._list)
    sieve.extend(primes[count - 1])
    if tuple(sieve._list) != tuple(primes[:count]):
        raise ValueError(f"The starting cache is not the declared prefix for {arguments}")
    try:
        prime = sieve[rank]
    except IndexError:
        if rank <= len(sieve._list):
            raise
        prime = 0
    if list(sieve._list) != primes[:len(sieve._list)]:
        raise ValueError(f"Upstream cache contents diverged for {arguments}")
    return len(sieve._list) * 100 + prime


def run_replay():
    archive = DATA / "sympy"
    raw_manifest = MANIFEST.read_bytes()
    record = json.loads(raw_manifest)
    for name, digest in record["archive_sha256"].items():
        if sha256((archive / name).read_bytes()).hexdigest() != digest:
            raise ValueError(f"Archive integrity failed for {name}")
    supplied, held = (tuple(map(tuple, record[field])) for field in ("supplied", "held"))
    domain = tuple(product(record["declared_cache_sizes"], record["declared_query_ranks"]))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions for the declared domain")
    exposed = set(guard_partitions())
    for name in ("manifest-v1.json", "documented-v1.json", "documented-extension-v2.json"):
        previous = json.loads((DATA / name).read_text())
        exposed.update(shape_id(case[field]) for case in previous.get("cases", [previous])
                       for field in ("source", "reference"))
    if any(shape_id(record[field]) in exposed for field in ("source", "reference")):
        raise ValueError("Structural overlap with an exposed cohort")

    first, second = trial_division(120), eratosthenes(120)
    if first != second:
        raise ValueError("The independently computed prime tables differ")
    fixed = {arguments: expected(first, *arguments) for arguments in domain}
    oracle = MiniCOracle()
    diverging = []
    for version, field in (("before", "source"), ("after", "reference")):
        sieve_type, array = native(archive / f"{version}.py.txt")
        for arguments in domain:
            observed = read_native(sieve_type, array, first, arguments)
            if version == "after" and observed != fixed[arguments]:
                raise ValueError(f"Fixed upstream lookup disagrees with the numeric reference for {arguments}")
            if version == "before" and observed != fixed[arguments]:
                diverging.append(arguments)
            vector = Vector(arguments=arguments, expected=observed)
            result = oracle.verify(record[field], record["entry"], (vector,), ExecutionLimits())
            if len(result.observations) != 1 or not result.observations[0].matches():
                raise ValueError(f"Adaptation differs from upstream {version} at {arguments}: {result.status}")
    if not (set(diverging) & set(supplied) and set(diverging) & set(held)):
        raise ValueError("Each evidence partition must expose the documented difference")

    case = Case(record["family"], record["partition"], record["source"], record["reference"],
                supplied, held, record["entry"])
    vectors = lambda inputs: tuple(Vector(arguments=row, expected=fixed[row]) for row in inputs)
    return {
        "schema_version": 1, "partition": case.partition, "repository": record["repository"],
        "manifest_sha256": sha256(raw_manifest).hexdigest(),
        "fidelity": {"cache_and_rank_pairs": len(domain), "changed_pairs": [list(row) for row in diverging]},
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
        print("Phase 15 SymPy documented extension reproduced.")
    else:
        print(json.dumps(result, indent=2, sort_keys=True))
