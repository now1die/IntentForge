"""Verify five pinned mathematical and logical selection groups and label frozen V4 pools."""
import argparse
from collections import deque
from decimal import Decimal, ROUND_DOWN, ROUND_HALF_EVEN, ROUND_HALF_UP, ROUND_UP
from hashlib import sha256
from itertools import chain, islice, product, repeat
import json
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from types import SimpleNamespace

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_context import Example, Requirement
from ai.intention_phase15_bounded import experiment_bounded
from vm.behavioral_executor import MiniCOracle

from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import verify_adaptation
from .phase15_semantic_data import Case
from .phase15_semantic_evaluate import signature

ARCHIVE_NAMES = (
    "ts-proto-timestamp", "babel-fractional-seconds", "more-itertools-replace-empty",
    "vega-degenerate-arc", "bigjs-explicit-round-down",
)
PREFIX = "external-selection-"
REPORTS = {PREFIX + name: f"phase15-{PREFIX}{name}-v1.json" for name in ARCHIVE_NAMES}
DEFINITE = {Status.MATCHES_SUPPLIED_TESTS, Status.MISMATCHES_SUPPLIED_TESTS}


def python_scope(archive, side, bindings):
    path = archive / f"{side}.py.txt"
    namespace = dict(bindings)
    exec(compile(path.read_text(), str(path), "exec"), namespace)
    return namespace


def native_babel(archive, side, domain):
    scope = python_scope(archive, side, {"SupportsInt": int})
    for (units,) in domain:
        def render(value, length):
            return scope["format"](None, value, length)
        sample = SimpleNamespace(value=SimpleNamespace(microsecond=100 * units + 10), format=render)
        yield int(scope["format_frac_seconds"](sample, 3))


def native_replace(archive, side, domain):
    scope = python_scope(archive, side, dict(_marker=object(), deque=deque, islice=islice, chain=chain, repeat=repeat))
    for length, width in domain:
        original = list(range(length))
        result = list(scope["replace"](original, lambda *args: False, (), window_size=width))
        if result == [None] and not original:
            yield -1
        elif result == original:
            yield len(result)
        else:
            raise ValueError("Unrecognised native replacement result")


def native_stamp(archive, side, domain):
    driver = """
const rows = JSON.parse(process.argv[1]);
console.log(JSON.stringify(rows.map(([ms]) => {
  const {seconds, nanos} = toTimestamp(new Date(ms));
  return 2000 * seconds + nanos / 1000000;
})));
"""
    excerpt = (archive / f"{side}.ts.txt").read_text()
    yield from node(excerpt + driver, domain, "module-typescript")


def native_big(archive, side, domain):
    driver = """
const Big = module.exports;
if (Big.RM !== 1) throw new Error("Unexpected rounding default");
const rows = JSON.parse(process.argv[1]);
console.log(JSON.stringify(rows.map(([tenths, mode]) => {
  const input = Math.floor(tenths / 10) + "." + (tenths % 10);
  return Number(new Big(input).toFixed(0, mode));
})));
"""
    excerpt = (archive / f"{side}.js.txt").read_text()
    yield from node(excerpt + driver, domain, "commonjs")


def native_vega(archive, side, domain):
    driver = """
import render from "./path/render.js";
const rows = JSON.parse(process.argv[2]);
console.log(JSON.stringify(rows.map(([rx, ry, end]) => {
  const segments = [];
  render({
    moveTo() {},
    lineTo(x, y) {
      if (x !== end || y !== 0) throw new Error("Unexpected line endpoint");
      segments.push(1);
    },
    bezierCurveTo(...points) {
      if (points.some(x => !Number.isFinite(x))) throw new Error("Non-finite curve");
      segments.push(2);
    }
  }, [["M", 0, 0], ["A", rx, ry, 0, 0, 1, end, 0]], 0, 0);
  if (segments.every(x => x === 2)) return segments.length ? 2 : 0;
  if (segments.length === 1 && segments[0] === 1) return 1;
  throw new Error("Unexpected segment sequence");
})));
"""
    with TemporaryDirectory(prefix="intentforge-vega-selection-") as temp:
        work = Path(temp)
        (work / "package.json").write_text('{"type":"module"}')
        for source, target in ((f"{side}.js.txt", "path/render.js"), ("arc.js.txt", "path/arc.js"),
                               ("constants.js.txt", "util/constants.js")):
            path = work / target
            path.parent.mkdir(exist_ok=True)
            path.write_bytes((archive / source).read_bytes())
        (work / "driver.mjs").write_text(driver)
        result = run(["node", "driver.mjs", json.dumps(domain)], cwd=work, check=True,
                     capture_output=True, text=True, timeout=15)
        yield from json.loads(result.stdout)


def node(source, domain, mode):
    result = run(["node", f"--input-type={mode}", "-e", source, json.dumps(domain)],
                 check=True, capture_output=True, text=True, timeout=15)
    return json.loads(result.stdout)


def timestamp_expected(args):
    seconds, remainder = divmod(args[0], 1000)
    return 2000 * seconds + remainder


def big_expected(args):
    tenths, mode = args
    rounding = (ROUND_DOWN, ROUND_HALF_UP, ROUND_HALF_EVEN, ROUND_UP)[mode]
    return int(Decimal(tenths).scaleb(-1).to_integral_value(rounding=rounding))


CASES = {
    "ts-proto-timestamp": (native_stamp, timestamp_expected),
    "babel-fractional-seconds": (native_babel, lambda args: int(f"{args[0] * 100 + 10:06d}"[:3])),
    "more-itertools-replace-empty": (native_replace, lambda args: len(range(args[0]))),
    "vega-degenerate-arc": (native_vega, lambda args: 0 if args[2] == 0 else 1 if min(args[:2]) == 0 else 2),
    "bigjs-explicit-round-down": (native_big, big_expected),
}


def worker_check(socket, source, entry, vectors, expected_status):
    from backend.app.routes.behavioral import wire
    from execution_service.contracts import Batch, LocalLimits, Program

    batch = Batch(entry_point=entry, vectors=tuple(row.model_dump() for row in vectors),
                  limits=LocalLimits(), trace=False, programs=(Program(source=source),))
    response = wire(socket, "/internal/verify", batch.model_dump_json())
    if response["availability"].get("boundary") != "isolated-local-v1":
        raise ValueError("The isolated Mini-C worker is unavailable")
    actual_status = response["result"]["runs"][0]["status"]
    if actual_status != expected_status:
        raise ValueError(f"Isolated holdout disagrees for {entry}: {actual_status} versus {expected_status}")


def score(oracle, case, expected, worker_socket=None):
    supplied, holdout = (
        tuple(Vector(arguments=args, expected=expected(args)) for args in inputs)
        for inputs in (case.supplied, case.held)
    )
    requirement = Requirement(examples=tuple(Example(row.arguments, row.expected) for row in supplied))
    target = signature(case.reference)
    rows = []
    for cohort, source in (("defect", case.before), ("control", case.reference)):
        report = experiment_bounded(source, case.entry, requirement)
        observations = []
        for candidate in report["candidates"]:
            proposed = candidate["source"]
            statuses = [oracle.verify(proposed, case.entry, subset, ExecutionLimits()).status
                        for subset in (supplied, holdout)]
            if worker_socket:
                worker_check(worker_socket, proposed, case.entry, holdout, statuses[1])
            observations.append({
                "id": candidate["id"],
                "exact": signature(proposed) == target,
                "supplied": statuses[0] == Status.MATCHES_SUPPLIED_TESTS,
                "held": statuses[1] == Status.MATCHES_SUPPLIED_TESTS,
                "supplied_status": statuses[0].value,
                "held_status": statuses[1].value,
                "qualifying_label": all(status in DEFINITE for status in statuses),
            })
        rows.append({"cohort": cohort, "status": report["status"], "observations": observations})
    return rows


def replay(name, *, verify_only=False, worker_socket=None):
    from .phase15_screening import ARCHIVES, DEVELOPMENT_ARCHIVES, fingerprint

    stem = PREFIX + name
    native, expected = CASES[name]
    peers = (ARCHIVES | DEVELOPMENT_ARCHIVES).keys() | REPORTS.keys()
    manifest, digest = checked_manifest(DATA / f"{stem}.json", name, ("manifest-v1.json", "documented-v1.json"))
    for peer in peers - {stem}:
        fixture = json.loads((DATA / f"{peer}.json").read_text())
        if (any(manifest[key].casefold() == fixture[key].casefold() for key in ("repository", "family"))
                or set(fingerprint(manifest)).intersection(fingerprint(fixture))):
            raise ValueError(f"{stem} overlaps {peer}")
    freeze = sha256((DATA / "bounded-v4-freeze.json").read_bytes()).hexdigest()
    if (manifest["partition"] != stem or manifest["eligibility"] != "development_and_selection_only"
            or manifest["v4_freeze"] != freeze):
        raise ValueError("Invalid selection partition or frozen generator")
    domain = tuple(product(*(range(low, high + 1) for low, high in manifest["ranges"])))
    supplied, held = (tuple(map(tuple, manifest[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions")
    native_outputs = tuple(tuple(native(DATA / name, side, domain)) for side in ("buggy", "fixed"))
    if native_outputs[1] != tuple(map(expected, domain)):
        raise ValueError(f"{stem} fixed native output differs from its independent reference")
    oracle = MiniCOracle()
    changed = verify_adaptation(oracle, manifest, domain, native_outputs)
    if not (changed.intersection(supplied) and changed.intersection(held)):
        raise ValueError("Each evidence partition needs an observed defect")
    report = {"schema_version": 2, "cohort": stem, "repository": manifest["repository"],
              "family": manifest["family"], "manifest_sha256": digest, "native_fidelity_pairs": len(domain),
              "changed_pairs": len(changed), "changed_supplied": len(changed.intersection(supplied)),
              "changed_held": len(changed.intersection(held))}
    if verify_only:
        return report
    case = Case(manifest["family"], stem, manifest["source"], manifest["reference"], supplied, held, manifest["entry"])
    rows = score(oracle, case, expected, worker_socket)
    return report | {
        "top_candidate_labels": sum(bool(row["observations"] and row["observations"][0]["qualifying_label"]) for row in rows),
        "qualifying_labels": sum(value["qualifying_label"] for row in rows for value in row["observations"]),
        "rows": rows,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", nargs="?", choices=ARCHIVE_NAMES)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--verify-native", action="store_true")
    parser.add_argument("--worker-socket", type=Path, help="Cross-check candidate holdouts with the existing isolated worker")
    args = parser.parse_args()
    if not (args.archive or args.check or args.verify_native):
        parser.error("Choose an archive to print its report")
    for name in (args.archive,) if args.archive else ARCHIVE_NAMES:
        report = replay(name, verify_only=args.verify_native, worker_socket=args.worker_socket)
        if args.check:
            if report != json.loads((DATA.parent / "reports" / REPORTS[PREFIX + name]).read_text()):
                raise SystemExit(f"Selection replay differs for {name}")
            print(f"Selection replay reproduced for {name}")
        elif args.verify_native:
            print(f"{name}: verified {report['native_fidelity_pairs']} inputs per native and Mini-C revision")
        else:
            print(json.dumps(report, indent=2, sort_keys=True))
