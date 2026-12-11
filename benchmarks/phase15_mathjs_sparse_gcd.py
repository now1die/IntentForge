"""Replay the documented mathjs sparse-cell gcd against both pinned revisions."""
import argparse
from hashlib import sha256
from itertools import product
import json
from math import gcd
from pathlib import Path
from shutil import copyfileobj
from subprocess import run
from tarfile import open as tar_open
from tempfile import TemporaryDirectory
from urllib.request import urlopen

from vm.behavioral_executor import MiniCOracle

from .phase15_contractual_evaluate import REPORT as V3_FREEZE
from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import V3_EXPOSURES, score_v3_case, verify_adaptation
from .phase15_paired_review import COHORTS
from .phase15_semantic_data import Case

ARCHIVE = "mathjs-sparse-gcd"
MANIFEST = DATA / "documented-mathjs-sparse-gcd-v3.json"
REPORT = DATA.parent / "reports" / "phase15-documented-mathjs-sparse-gcd-v3.json"
NATIVE_DRIVER = """
import math from './src/defaultInstance.js';
const inputs = JSON.parse(process.argv[1]);
console.log(JSON.stringify(inputs.map(([x, y]) =>
    math.gcd(math.sparse([[x]]), math.sparse([[y]])).get([0, 0]))));
"""


def native(side, revision, algorithm, domain):
    pinned = DATA / ARCHIVE
    with TemporaryDirectory(prefix="intentforge-mathjs-") as directory:
        root = Path(directory)
        archive = root / "native.tar.gz"
        with urlopen(f"https://codeload.github.com/josdejong/mathjs/tar.gz/{revision}", timeout=30) as response:
            with archive.open("wb") as output:
                copyfileobj(response, output)
        prefix = f"mathjs-{revision}"
        with tar_open(archive, "r:gz") as compressed:
            members = [row for row in compressed.getmembers() if row.name.startswith(f"{prefix}/src/")
                       or row.name in {f"{prefix}/package.json", f"{prefix}/package-lock.json"}]
            compressed.extractall(root, members=members, filter="data")
        project = root / prefix
        expected_digest = (pinned / f"{side}.lock.sha256").read_text().strip()
        if sha256((project / "package-lock.json").read_bytes()).hexdigest() != expected_digest:
            raise ValueError(f"Unexpected lockfile for mathjs {side}")
        for path, snapshot in (("src/function/arithmetic/gcd.js", f"{side}.gcd.js.txt"),
                               (f"src/type/matrix/utils/{algorithm}.js", f"{side}.{algorithm}.js.txt")):
            if (project / path).read_bytes() != (pinned / snapshot).read_bytes():
                raise ValueError(f"Unexpected native source for mathjs {side}: {path}")
        run(["npm", "ci", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund",
             "--cache", str(root / "npm-cache")], cwd=project, check=True, capture_output=True, text=True, timeout=120)
        result = run(["node", "--input-type=module", "-e", NATIVE_DRIVER, json.dumps(domain)],
                     cwd=project, check=True, capture_output=True, text=True, timeout=30)
    return tuple(json.loads(result.stdout))


def expected(args):
    return gcd(*args)


def replay():
    earlier = {*V3_EXPOSURES, *(f"{stem}.json" for stem in COHORTS["contractual-v3"] if stem != MANIFEST.stem)}
    fixture, digest = checked_manifest(MANIFEST, ARCHIVE, sorted(earlier))
    freeze = sha256(V3_FREEZE.read_bytes()).hexdigest()
    if freeze != fixture["v3_freeze"]:
        raise ValueError("The pinned v3 freeze differs")
    lower, upper = fixture["operand_range"]
    domain = tuple(product(range(lower, upper + 1), repeat=2))
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions")
    before = native("before", fixture["buggy_revision"], "matAlgo04xSidSid", domain)
    after = native("after", fixture["fixed_revision"], "matAlgo05xSfSf", domain)
    if after != tuple(map(expected, domain)):
        raise ValueError("Fixed mathjs does not match the independent integer GCD")
    oracle = MiniCOracle()
    changed = verify_adaptation(oracle, fixture, domain, (before, after))
    if not (changed.intersection(supplied) and changed.intersection(held)):
        raise ValueError("Each partition needs an upstream mismatch")
    case = Case(fixture["family"], fixture["partition"], fixture["source"], fixture["reference"],
                supplied, held, fixture["entry"])
    return {"schema_version": 1, "repository": fixture["repository"], "partition": fixture["partition"],
            "manifest_sha256": digest, "authored_freeze_sha256": freeze,
            "denominators": {"documented_defects": 1, "clean_controls": 1, "projects": 1, "families": 1},
            "fidelity": {"tested_pairs": len(domain), "changed_pairs": len(changed),
                         "changed_supplied": len(changed.intersection(supplied)),
                         "changed_held": len(changed.intersection(held)), "supplied": len(supplied), "held": len(held)},
            "promotion": "sample_below_preregistered_threshold", "rows": score_v3_case(oracle, case, expected)}


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check", action="store_true")
    report = replay()
    if cli.parse_args().check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("The frozen mathjs sparse gcd replay differs.")
        print("Phase 15 documented mathjs sparse gcd extension reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
