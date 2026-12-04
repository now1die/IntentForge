"""Label bounded repair candidates on a pinned Ethiopian calendar selection case."""
import argparse
from datetime import date, timedelta
import json
import os
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

from vm.behavioral_executor import MiniCOracle

from .phase15_extension import DATA, checked_manifest
from .phase15_external_selection import score_candidates
from .phase15_fresh_case import V3_EXPOSURES, verify_adaptation
from .phase15_paired_review import COHORTS
from .phase15_semantic_data import Case

ARCHIVE = "ethiocal-new-year"
MANIFEST = DATA / "external-selection-ethiocal-new-year.json"
REPORT = DATA.parent / "reports" / "phase15-external-selection-ethiocal-v1.json"


def native(side, first, last):
    with TemporaryDirectory(prefix="intentforge-ethiocal-") as directory:
        root = Path(directory)
        for module in ("gregorian", "helper"):
            archived = (DATA / ARCHIVE / f"{side}.{module}.go.txt").read_text()
            (root / f"{module}.go").write_text(archived.replace("package dateconverter", "package main", 1))
        (root / "main.go").write_text(f'''package main
import "fmt"
func main() {{
    for year := {first}; year <= {last}; year++ {{
        converted, err := Gregorian(year, 1, 1)
        if err != nil || int(converted.Month()) != 9 {{ panic("unexpected Gregorian date") }}
        fmt.Println(converted.Day())
    }}
}}
''')
        go = os.getenv("INTENTFORGE_GO", "go")
        result = run([go, "run", "main.go", "gregorian.go", "helper.go"], cwd=root,
                     check=True, capture_output=True, text=True, timeout=75)
    return tuple(map(int, result.stdout.splitlines()))


def expected(args):
    year, = args
    # The published Meskerem 1 anchor advances by the lengths of the
    # intervening Ethiopian years. Gregorian conversion is done by datetime.
    elapsed = sum(365 + (prior % 4 == 3) for prior in range(2016, year))
    result = date(2023, 9, 12) + timedelta(days=elapsed)
    if result.month != 9 or result.year != year + 7:
        raise ValueError("Ethiocal reference is outside the declared September domain")
    return result.day


def replay():
    names = {path for path in V3_EXPOSURES if path != MANIFEST.name}
    names.update(f"{stem}.json" for cohort in COHORTS.values() for stem in cohort)
    names.add("documented-itertools-pad-v4.json")
    fixture, integrity = checked_manifest(MANIFEST, ARCHIVE, sorted(names))
    if fixture["eligibility"] != "development_and_selection_only":
        raise ValueError("Selection must remain separate from final evaluation")
    first, last = fixture["range"]
    domain = tuple((year,) for year in range(first, last + 1))
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions")
    before, after = (native(side, first, last) for side in ("before", "after"))
    if after != tuple(map(expected, domain)):
        raise ValueError("Fixed Ethiocal dates disagree with the independent year-length reference")
    oracle = MiniCOracle()
    changed = verify_adaptation(oracle, fixture, domain, (before, after))
    if not (changed.intersection(supplied) and changed.intersection(held)):
        raise ValueError("Each partition needs an upstream mismatch")
    case = Case(fixture["family"], fixture["partition"], fixture["source"], fixture["reference"],
                supplied, held, fixture["entry"])
    rows = score_candidates(oracle, case, expected)
    return {"schema_version": 1, "cohort": fixture["partition"], "repository": fixture["repository"],
            "family": fixture["family"], "manifest_sha256": integrity, "native_fidelity_pairs": len(domain),
            "changed_pairs": len(changed), "changed_supplied": len(changed.intersection(supplied)),
            "changed_held": len(changed.intersection(held)),
            "top_candidate_labels": sum(bool(row["observations"]) for row in rows),
            "calibration": "insufficient_independent_labels", "rows": rows}


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check", action="store_true")
    report = replay()
    if cli.parse_args().check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("The external Ethiocal selection replay differs.")
        print("Phase 15 native Ethiocal selection replay reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
