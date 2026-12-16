"""Replay the first separately frozen v4 defect and matched control."""
import argparse
from collections import deque
from hashlib import sha256
from itertools import product
import json
import os
from pathlib import Path
from shutil import copyfile
from subprocess import run
from tempfile import TemporaryDirectory

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_context import Example, Requirement
from ai.intention_phase15_bounded import experiment_bounded
from vm.behavioral_executor import MiniCOracle

from .phase15_contractual_data import CASES
from .phase15_evaluate import shipped
from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import V3_EXPOSURES
from .phase15_semantic_data import Case
from .phase15_semantic_evaluate import metrics, outcomes, shape_id

ARCHIVE = "rust-itertools-pad"
MANIFEST = DATA / "documented-itertools-pad-v4.json"
REPORT = DATA.parent / "reports" / "phase15-documented-itertools-pad-v4.json"
EARLIER = (*V3_EXPOSURES, "documented-cyberchef-median-v3.json", "documented-llama-cpp-slice-v3.json",
           "documented-commons-numbers-fraction-v3.json", "documented-go-binomial-v3.json")


def expected(args):
    count, minimum = args
    seq = deque((*range(1, count + 1), *(20 + i for i in range(count, minimum))))
    first = seq.popleft() if seq else 0
    second = seq.pop() if seq else 0
    encoded = 100 * first + second
    length = max(count, minimum)
    first_formula = 1 if count else 20 if minimum else 0
    last_formula = (count if count == length else 19 + length) if length > 1 else 0
    if encoded != 100 * first_formula + last_formula:
        raise ValueError("Independent padded iterator references disagree")
    return encoded


def native(domain):
    archive = DATA / ARCHIVE
    pairs = ",".join(f"({n},{m})" for n, m in domain)
    driver = '''
#[macro_use]
mod debug_macro;
mod size_hint;
mod before;
mod after;

fn main() {
    for (count, minimum) in [''' + pairs + '''] {
        let values: Vec<usize> = (1..=count).collect();
        let mut old = before::pad_using(values.clone().into_iter(), minimum, |i| 20+i);
        let mut fixed = after::pad_using(values.into_iter(), minimum, |i| 20+i);
        println!("{}", 100*old.next().unwrap_or(0) + old.next_back().unwrap_or(0));
        println!("{}", 100*fixed.next().unwrap_or(0) + fixed.next_back().unwrap_or(0));
    }
}
'''
    rustc = os.getenv("INTENTFORGE_RUSTC", "rustc")
    with TemporaryDirectory(prefix="intentforge-itertools-pad-") as directory:
        path = Path(directory)
        for name in ("before", "after", "debug_macro", "size_hint"):
            copyfile(archive / f"{name}.rs.txt", path / f"{name}.rs")
        main = path / "main.rs"
        main.write_text(driver)
        exe = path / "pad"
        run([rustc, "--edition", "2018", str(main), "-o", str(exe)],
            cwd=path, check=True, capture_output=True, text=True, timeout=45)
        result = run([str(exe)], check=True, capture_output=True, text=True, timeout=5)
    values = tuple(map(int, result.stdout.splitlines()))
    return values[::2], values[1::2]


def score(oracle, case, expected_return=expected):
    supplied, held = (tuple(Vector(arguments=args, expected=expected_return(args)) for args in partition)
                      for partition in (case.supplied, case.held))
    rows = []
    for cohort, source in (("documented-defect", case.before), ("matched-control", case.reference)):
        actual = oracle.verify(source, case.entry, supplied, ExecutionLimits()).status.value
        for mode, offered in (("examples", supplied), ("code_only", ())):
            labels = tuple(Example(row.arguments, row.expected) for row in offered)
            report = experiment_bounded(source, case.entry, Requirement(examples=labels) if labels else None)
            pools = {"bounded-v4": report["candidates"], "shipped-13": shipped(source, case.entry, labels, mode)}
            observed = {name: outcomes(oracle, pool, case, offered, held) for name, pool in pools.items()}
            rows.append({"cohort": cohort, "mode": mode, "original_supplied": actual,
                         "experimental_status": report["status"], "outcomes": observed,
                         "profiles": {name: metrics(observations, cohort == "matched-control", guided=bool(offered))
                                      for name, observations in observed.items()}})
    return rows


def replay():
    fixture, integrity = checked_manifest(MANIFEST, ARCHIVE, EARLIER)
    authored = {shape_id(code) for case in CASES for code in (case.before, case.reference)}
    peers = [json.loads((DATA / name).read_text()) for name in EARLIER]
    if any(fixture["repository"] == row.get("repository") or fixture["family"] == row.get("family") for row in peers):
        raise ValueError("Independent case overlaps an exposed repository or family")
    if any(shape_id(fixture[key]) in authored for key in ("source", "reference")):
        raise ValueError("Structural overlap with the authored sets")
    freeze = (DATA / "bounded-v4-freeze.json").read_bytes()
    if sha256(freeze).hexdigest() != fixture["v4_freeze"]:
        raise ValueError("The pinned v4 freeze differs")
    domain = tuple(product(*(range(lo, hi + 1) for lo, hi in fixture["ranges"])))
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions")
    old, fixed = native(domain)
    if fixed != tuple(map(expected, domain)):
        raise ValueError("Fixed native results disagree with the independent reference")
    oracle = MiniCOracle()
    for key, outputs in (("source", old), ("reference", fixed)):
        vectors = tuple(Vector(arguments=args, expected=result) for args, result in zip(domain, outputs, strict=True))
        for offset in range(0, len(vectors), 8):
            batch = vectors[offset:offset + 8]
            verdict = oracle.verify(fixture[key], fixture["entry"], batch, ExecutionLimits())
            if len(verdict.observations) != len(batch) or verdict.status != Status.MATCHES_SUPPLIED_TESTS:
                raise ValueError(f"Mini-C adaptation differs in {key} at batch {offset}")
    changed = {args for args, a, b in zip(domain, old, fixed, strict=True) if a != b}
    if not (changed.intersection(supplied) and changed.intersection(held)):
        raise ValueError("Each partition needs an upstream mismatch")
    case = Case(fixture["family"], fixture["partition"], fixture["source"], fixture["reference"],
                supplied, held, fixture["entry"])
    return {"schema_version": 1, "repository": fixture["repository"], "partition": fixture["partition"],
            "configuration_revision": json.loads(freeze)["configuration_revision"], "manifest_sha256": integrity,
            "denominators": {"documented_defects": 1, "clean_controls": 1, "projects": 1, "families": 1},
            "fidelity": {"tested_pairs": len(domain), "changed_pairs": len(changed),
                         "changed_supplied": len(changed.intersection(supplied)), "changed_held": len(changed.intersection(held)),
                         "supplied": len(supplied), "held": len(held)},
            "promotion": "sample_below_preregistered_threshold", "rows": score(oracle, case)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    report = replay()
    if parser.parse_args().check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("The frozen v4 independent replay differs.")
        print("Phase 15 frozen v4 independent replay reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
