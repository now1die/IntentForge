"""Replay one separately pinned documented lookup-table defect with native fidelity."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

from ai.behavior_oracle import ExecutionLimits, Vector
from ai.intention_context import Example
from ai.intention_phase15 import experiment as arithmetic
from ai.intention_phase15_semantic import experiment_semantic
from vm.behavioral_executor import MiniCOracle

from .phase15_evaluate import shipped
from .phase15_semantic_evaluate import ARTIFACT, guard_partitions, metrics, outcomes, patch_features, shape_id
from .phase15_semantic_data import Case

DATA = Path(__file__).resolve().parent / "phase15_data"
REPORT = DATA.parent / "reports" / "phase15-documented-extension-v2.json"


def checked_manifest(path, archive, earlier):
    raw = path.read_bytes()
    row = json.loads(raw)
    for name, digest in row["archive_sha256"].items():
        if sha256((DATA / archive / name).read_bytes()).hexdigest() != digest:
            raise ValueError(f"Archive integrity failed for {archive}/{name}")
    exposed = set(guard_partitions())
    for name in earlier:
        previous = json.loads((DATA / name).read_text())
        exposed.update(shape_id(case[field]) for case in previous.get("cases", [previous])
                       for field in ("source", "reference"))
    if any(shape_id(row[field]) in exposed for field in ("source", "reference")):
        raise ValueError("Structural overlap with an exposed cohort")
    return row, sha256(raw).hexdigest()


def native(name, manifest):
    root = DATA / "guava"
    file = f"{name}.java.txt"
    archived = (root / file).read_bytes()
    if sha256(archived).hexdigest() != manifest["archive_sha256"][file]:
        raise ValueError(f"Unexpected hash for {file}")
    # The archive is a pinned, reviewed upstream class. Only the wrapper is authored.
    source = '''
import java.util.Arrays;
class Lookup {
    public static void main(String[] args) {
        for (int code = 0; code < 128; ++code) {
            System.out.println(AsciiDigits.digit((char) code));
        }
    }
''' + archived.decode() + "}\n"
    with TemporaryDirectory(prefix="intentforge-guava-") as work:
        script = Path(work) / "Lookup.java"
        script.write_text(source)
        result = run(["java", str(script)], cwd=work, check=True, capture_output=True, text=True, timeout=25)
    return [int(value) for value in result.stdout.splitlines()]


def expected(code):
    alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    index = alphabet.find(chr(code).upper())
    try:
        converted = int(chr(code), 36)
    except ValueError:
        converted = -1
    if index != converted:
        raise ValueError(f"Independent ASCII interpretations disagree at {code}")
    return index


def run_replay():
    manifest_text = (DATA / "documented-extension-v2.json").read_bytes()
    manifest = json.loads(manifest_text)
    if set(manifest["supplied"]) & set(manifest["held"]):
        raise ValueError("Overlapping evidence partitions")
    partitions = guard_partitions()
    for field in ("source", "reference"):
        if shape_id(manifest[field]) in partitions:
            raise ValueError("Overlap with the authored development or selection corpus")
    for file, digest in manifest["archive_sha256"].items():
        if sha256((DATA / "guava" / file).read_bytes()).hexdigest() != digest:
            raise ValueError(f"Archive integrity failed for {file}")

    oracle = MiniCOracle()
    previous, fixed = native("before", manifest), native("after", manifest)
    expected_all = [expected(code) for code in range(128)]
    if fixed != expected_all or len(previous) != len(fixed):
        raise ValueError("Unexpected upstream behavior or omitted ASCII input")
    for field, upstream in (("source", previous), ("reference", fixed)):
        for offset in range(0, 128, 8):
            checks = tuple(Vector(arguments=(code,), expected=upstream[code])
                           for code in range(offset, min(offset + 8, 128)))
            result = oracle.verify(manifest[field], manifest["entry"], checks, ExecutionLimits())
            if not all(row.matches() for row in result.observations) or len(result.observations) != len(checks):
                raise ValueError(f"Native and adapted outputs differ for {field} at block {offset}")
    changed = [code for code, (a, b) in enumerate(zip(previous, fixed, strict=True)) if a != b]
    if not (set(changed) & set(manifest["supplied"]) and set(changed) & set(manifest["held"])):
        raise ValueError("Both evidence partitions must distinguish the original")
    case = Case(manifest["family"], manifest["partition"], manifest["source"], manifest["reference"],
                tuple((code,) for code in manifest["supplied"]), tuple((code,) for code in manifest["held"]),
                manifest["entry"])
    supplied = tuple(Vector(arguments=args, expected=expected(args[0])) for args in case.supplied)
    held = tuple(Vector(arguments=args, expected=expected(args[0])) for args in case.held)
    rows = compare(oracle, case, supplied, held)
    return {"schema_version":1, "partition":case.partition, "repository":manifest["repository"],
            "manifest_sha256":sha256(manifest_text).hexdigest(), "fidelity":{"ascii_inputs":128,"changed_codes":changed},
            "denominators":{"projects":1,"families":1,"documented_defects":1,"clean_controls":1,
                            "supplied_per_case":len(supplied),"held_out_per_case":len(held)},
            "promotion":"sample_below_preregistered_threshold", "rows":rows}


def compare(oracle, case, supplied, held):
    weights = json.loads(ARTIFACT.read_text())["weights"]

    def margin(row):
        return sum(value * weights.get(key, 0) for key, value in patch_features(row).items())

    rows = []
    for cohort, source in (("documented-defects", case.before), ("correct-controls", case.reference)):
        for mode in ("examples", "code_only"):
            guided = mode == "examples"
            examples = tuple(Example(row.arguments, row.expected) for row in supplied) if guided else ()
            detailed = experiment_semantic(source, case.entry, examples)
            pool = detailed["candidates"]
            variants = {
                "semantic-v2": pool,
                "semantic-single": experiment_semantic(source, case.entry, examples, pairs=False)["candidates"],
                "arithmetic-v1": arithmetic(source, case.entry, examples)["candidates"],
                "shipped-13": shipped(source, case.entry, examples, mode),
                "logistic-v2": sorted(pool, key=lambda candidate: -margin(candidate)),
                "hybrid-v2": sorted(pool, key=lambda candidate: (candidate["cost"], -margin(candidate))),
            }
            observed = {
                name: outcomes(oracle, candidates, case, supplied if guided else (), held)
                for name, candidates in variants.items()
            }
            rows.append({"cohort":cohort, "mode":mode, "semantic_status":detailed["status"],
                         "hypotheses":len(detailed["hypotheses"]),
                         "profiles":{name:metrics(observations, cohort == "correct-controls", guided=guided)
                                     for name, observations in observed.items()}, "outcomes":observed})
    return rows


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    result = run_replay()
    if args.check:
        assert result == json.loads(REPORT.read_text())
        print("Phase 15 Guava documented extension reproduced.")
    else:
        print(json.dumps(result, indent=2, sort_keys=True))
