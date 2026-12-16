"""Replay the pinned Narwhals duration projection on DuckDB and Mini-C."""
import argparse
from datetime import timedelta
from hashlib import sha256
import json

from vm.behavioral_executor import MiniCOracle

from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import verify_adaptation
from .phase15_later_cohorts import score_v2
from .phase15_screening import ARCHIVES, DEVELOPMENT_ARCHIVES
from .phase15_semantic_data import Case

ARCHIVE = "narwhals-duration-seconds"
STEM = f"documented-{ARCHIVE}-v2"
REPORT = DATA.parent / "reports" / f"phase15-{STEM}.json"


def native(domain, side):
    import duckdb

    class SelectExpression:
        def __init__(self):
            self.compliant = self

        def _with_elementwise(self, transform):
            return transform(duckdb.ColumnExpression("elapsed"))

    # The pinned method returns the expression through _with_elementwise.
    # The small wrapper supplies the DuckDB expression objects used by Narwhals.
    namespace = {"F": duckdb.FunctionExpression, "lit": duckdb.ConstantExpression,
                 "SECONDS_PER_MINUTE": 60, "US_PER_SECOND": 1_000_000, "DuckDBExpr": object}
    path = DATA / ARCHIVE / f"{side}.py.txt"
    exec(compile(path.read_text(), str(path), "exec"), namespace)
    expression = namespace["total_seconds"](SelectExpression())
    with duckdb.connect() as database:
        rows = database.sql("SELECT n, n * INTERVAL '1 second' AS elapsed FROM unnest(?) t(n) ORDER BY n",
                            params=[[n for (n,) in domain]])
        selected = rows.select(duckdb.ColumnExpression("n"), expression).fetchall()
    if tuple((input_value,) for input_value, _ in selected) != domain:
        raise ValueError("DuckDB replay changed the declared input domain")
    return tuple(result for _, result in selected)


def expected(args):
    elapsed, = args
    return int(timedelta(seconds=elapsed).total_seconds())


def verify():
    peers = (ARCHIVES.keys() | DEVELOPMENT_ARCHIVES.keys()) - {STEM}
    fixture, digest = checked_manifest(DATA / f"{STEM}.json", ARCHIVE, [f"{peer}.json" for peer in sorted(peers)])
    freeze = sha256((DATA.parent / "reports" / "phase15-semantic-development-v2.json").read_bytes()).hexdigest()
    if freeze != fixture["v2_freeze"] or fixture["partition"] != STEM:
        raise ValueError("V2 partition or freeze differs")
    domain = tuple((hour * 3600 + seconds,) for hour in fixture["domain_hours"] for seconds in fixture["domain_seconds"])
    supplied, held = (tuple(map(tuple, fixture[name])) for name in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid duration partition")
    before, after = (native(domain, side) for side in ("buggy", "fixed"))
    if after != tuple(map(expected, domain)):
        raise ValueError("Pinned DuckDB expression disagrees with timedelta")
    oracle = MiniCOracle()
    changed = verify_adaptation(oracle, fixture, domain, (before, after))
    if not changed.intersection(supplied) or not changed.intersection(held):
        raise ValueError("Both duration partitions need changed native behavior")
    case = Case(fixture["family"], STEM, fixture["source"], fixture["reference"], supplied, held, fixture["entry"])
    report = {"schema_version": 1, "repository": fixture["repository"], "partition": STEM,
              "manifest_sha256": digest, "authored_freeze_sha256": freeze,
              "denominators": {"documented_defects": 1, "clean_controls": 1, "projects": 1, "families": 1},
              "fidelity": {"tested_pairs": len(domain), "changed_pairs": len(changed),
                           "changed_supplied": len(changed.intersection(supplied)),
                           "changed_held": len(changed.intersection(held)), "supplied": len(supplied), "held": len(held)},
              "promotion": "sample_below_preregistered_threshold"}
    return oracle, case, report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--parity", action="store_true")
    args = parser.parse_args()
    oracle, case, report = verify()
    if not args.parity:
        report["rows"] = score_v2(oracle, case, expected)
    if args.check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("Narwhals V2 report differs.")
        print("Narwhals V2 report reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
