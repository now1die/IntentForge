"""Label independent bounded candidates on an exactly encoded floor defect."""
import argparse
import json
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

from vm.behavioral_executor import MiniCOracle

from .phase15_extension import DATA, checked_manifest
from .phase15_external_selection import score_candidates
from .phase15_fresh_case import V3_EXPOSURES, verify_adaptation
from .phase15_paired_review import COHORTS, V4_ARCHIVES
from .phase15_semantic_data import Case

ARCHIVE = "openimageio-negative-floor"
MANIFEST = DATA / "external-selection-openimageio-negative-floor.json"
REPORT = DATA.parent / "reports" / "phase15-external-selection-openimageio-v1.json"


def native(low, high):
    archive = DATA / ARCHIVE
    methods = [
        (archive / f"{side}.cpp.txt").read_text().replace("ifloor (float x)", f"{side}(float x)", 1)
        for side in ("before", "after")
    ]
    driver = f"""
int main() {{
    for (int units = {low}; units <= {high}; ++units) {{
        const float value = units * 0.5f;
        std::cout << before(value) << '\\n' << after(value) << '\\n';
    }}
}}
"""
    with TemporaryDirectory(prefix="intentforge-openimageio-floor-") as directory:
        root = Path(directory)
        source, binary = root / "replay.cc", root / "replay"
        source.write_text("#include <cmath>\n#include <iostream>\n" + "\n".join(methods) + driver)
        run(["c++", "-std=c++17", str(source), "-o", str(binary)], cwd=root, check=True, timeout=30)
        output = run([str(binary)], check=True, capture_output=True, text=True, timeout=5)
    rows = tuple(map(int, output.stdout.splitlines()))
    return rows[::2], rows[1::2]


def expected(args):
    units, = args
    return units // 2


def replay():
    earlier = {name for name in V3_EXPOSURES if name != MANIFEST.name}
    earlier.update(f"{stem}.json" for stages in COHORTS.values() for stem in stages)
    earlier.update(f"{stem}.json" for stem in V4_ARCHIVES)
    fixture, digest = checked_manifest(MANIFEST, ARCHIVE, sorted(earlier))
    if fixture["eligibility"] != "development_and_selection_only":
        raise ValueError("Selection must remain separate from final evaluation")
    low, high = fixture["range"]
    domain = tuple((units,) for units in range(low, high + 1))
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions")
    before, after = native(low, high)
    if after != tuple(map(expected, domain)):
        raise ValueError("The fixed native result differs from exact integer floor division")
    oracle = MiniCOracle()
    changed = verify_adaptation(oracle, fixture, domain, (before, after))
    if not (changed.intersection(supplied) and changed.intersection(held)):
        raise ValueError("Each partition needs an upstream mismatch")
    case = Case(fixture["family"], fixture["partition"], fixture["source"], fixture["reference"],
                supplied, held, fixture["entry"])
    rows = score_candidates(oracle, case, expected)
    return {"schema_version": 1, "cohort": fixture["partition"], "repository": fixture["repository"],
            "family": fixture["family"], "manifest_sha256": digest, "native_fidelity_pairs": len(domain),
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
            raise SystemExit("The OpenImageIO external selection replay differs.")
        print("Phase 15 native OpenImageIO selection replay reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
