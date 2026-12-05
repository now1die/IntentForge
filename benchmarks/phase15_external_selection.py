"""Label actual opt-in repair candidates on a separately pinned selection case."""
import argparse
from hashlib import sha256
from itertools import combinations_with_replacement
import json
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_context import Example, Requirement
from ai.intention_phase15_bounded import experiment_bounded
from vm.behavioral_executor import MiniCOracle

from .phase15_contractual_data import CASES
from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import V3_EXPOSURES
from .phase15_semantic_data import Case
from .phase15_semantic_evaluate import outcomes, shape_id

ARCHIVE = "commons-lang-range"
MANIFEST = DATA / "external-selection-commons-lang-range.json"
REPORT = DATA.parent / "reports" / "phase15-external-selection-v1.json"


def native(domain, name):
    values = ",".join("{" + f"{lo},{hi}" + "}" for lo, hi in domain)
    driver = '''
import org.apache.commons.lang.NumberRange;
class RangeReplay {
    public static void main(String[] args) {
        int[][] values={''' + values + '''};
        for (int[] range : values) {
            System.out.println(new NumberRange(range[0], range[1]).getMaximum());
        }
    }
}
'''
    with TemporaryDirectory(prefix="intentforge-range-") as directory:
        root = Path(directory)
        package = root / "org" / "apache" / "commons" / "lang"
        package.mkdir(parents=True)
        source = package / "NumberRange.java"
        source.write_bytes((DATA / ARCHIVE / f"{name}.java.txt").read_bytes())
        main = root / "RangeReplay.java"
        main.write_text(driver)
        run(["java", "-m", "jdk.compiler/com.sun.tools.javac.Main", "-d", str(root), str(source), str(main)],
            cwd=root, check=True, capture_output=True, text=True, timeout=30)
        result = run(["java", "-cp", str(root), "RangeReplay"], cwd=root, check=True,
                     capture_output=True, text=True, timeout=30)
    return tuple(map(int, result.stdout.splitlines()))


def score_candidates(oracle, case, expected):
    discovery = tuple(Vector(arguments=args, expected=expected(args)) for args in case.supplied)
    holdout = tuple(Vector(arguments=args, expected=expected(args)) for args in case.held)
    request = Requirement(examples=tuple(Example(row.arguments, row.expected) for row in discovery))
    rows = []
    for cohort, source in (("defect", case.before), ("control", case.reference)):
        report = experiment_bounded(source, case.entry, request)
        observed = outcomes(oracle, report["candidates"], case, discovery, holdout)
        rows.append({"cohort": cohort, "status": report["status"], "observations": observed})
    return rows


def replay():
    earlier = (*(name for name in V3_EXPOSURES if name != MANIFEST.name), "documented-cyberchef-median-v3.json", "documented-llama-cpp-slice-v3.json",
               "documented-commons-numbers-fraction-v3.json", "documented-go-binomial-v3.json")
    fixture, integrity = checked_manifest(MANIFEST, ARCHIVE, earlier)
    peers = [json.loads((DATA / name).read_text()) for name in earlier]
    if any(fixture["repository"] == row.get("repository") or fixture["family"] == row.get("family") for row in peers):
        raise ValueError("Selection overlaps an exposed repository or family")
    if fixture["eligibility"] != "development_and_selection_only":
        raise ValueError("Selection must remain separate from final evaluation")
    authored = {shape_id(code) for case in CASES for code in (case.before, case.reference)}
    if any(shape_id(fixture[key]) in authored for key in ("source", "reference")):
        raise ValueError("Structural overlap with the authored sets")
    lo, hi = fixture["range"]
    domain = tuple(combinations_with_replacement(range(lo, hi + 1), 2))
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions")
    old, fixed = (native(domain, name) for name in ("before", "after"))
    if fixed != tuple(b for _, b in domain) or fixed != tuple(map(max, domain)):
        raise ValueError("Independent endpoint references disagree")
    oracle = MiniCOracle()
    for key, outputs in (("source", old), ("reference", fixed)):
        vectors = tuple(Vector(arguments=args, expected=output) for args, output in zip(domain, outputs, strict=True))
        for offset in range(0, len(vectors), 8):
            batch = vectors[offset:offset + 8]
            result = oracle.verify(fixture[key], fixture["entry"], batch, ExecutionLimits())
            if result.status != Status.MATCHES_SUPPLIED_TESTS or len(result.observations) != len(batch):
                raise ValueError(f"Mini-C adaptation differs in {key}")
    case = Case(fixture["family"], fixture["partition"], fixture["source"], fixture["reference"],
                supplied, held, fixture["entry"])
    rows = score_candidates(oracle, case, max)
    return {"schema_version": 1, "cohort": fixture["partition"], "repository": fixture["repository"],
            "family": fixture["family"], "manifest_sha256": integrity, "native_fidelity_pairs": len(domain),
            "top_candidate_labels": sum(bool(row["observations"]) for row in rows),
            "calibration": "insufficient_independent_labels", "rows": rows}


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check", action="store_true")
    report = replay()
    if cli.parse_args().check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("The external selection replay differs.")
        print("Phase 15 native external selection replay reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
