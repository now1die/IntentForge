"""Measure development-only relational repairs without enrolling final cohort cases."""
import argparse
from hashlib import sha256
from itertools import product
import json
import os
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

from ai.behavior_oracle import Vector
from ai.intention_accumulator_repair import experiment_accumulator
from ai.intention_affine_returns import experiment_affine_returns
from ai.intention_context import Example, Requirement
from ai.intention_phase15_bounded import experiment_bounded
from ai.intention_phase15_contractual import experiment_contractual
from ai.intention_phase15_semantic import experiment_semantic
from vm.behavioral_executor import MiniCOracle

from .phase15_evaluate import shipped
from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import verify_adaptation
from .phase15_screening import ARCHIVES, DEVELOPMENT_ARCHIVES, fingerprint
from .phase15_semantic_data import Case
from .phase15_semantic_evaluate import metrics, outcomes

REPORT = DATA.parent / "reports" / "phase15-relational-math-development-v1.json"

AUTHORED = (
    ("branch-reassignment",
     "int f(int n){int out=n;if(n<0){out=n*2;}else{out=n*3;}out+=1;return out;}",
     "int f(int n){int out=n;if(n<0){out=n*5;}else{out=n*7;}out+=1;return out;}",
     lambda n: (5 * n if n < 0 else 7 * n) + 1, experiment_affine_returns),
    ("two-call-return",
     "int a(int x){return 2*x;} int b(int x){return x+3;} int f(int n){int y=a(n);y=b(y);return y;}",
     "int a(int x){return 5*x;} int b(int x){return x-7;} int f(int n){int y=a(n);y=b(y);return y;}",
     lambda n: 5 * n - 7, experiment_affine_returns),
    ("coupled-quadratic-accumulator",
     "int f(int n){int a=4;int b=2;for(int i=0;i<n;i++){b+=i*i+1;a+=b;}return a;}",
     "int f(int n){int a=4;int b=2;for(int i=0;i<n;i++){b+=i*i+3;a+=b;}return a;}",
     lambda n: 4 + 2 * max(n, 0) + sum((n - i) * (i * i + 3) for i in range(n)),
     experiment_accumulator),
    ("ambiguous-helper-offset",
     "int h(int x){return x+2;} int f(int n){return h(n)+3;}",
     "int h(int x){return x+4;} int f(int n){return h(n)+3;}",
     lambda n: n + 7, experiment_affine_returns),
)


def fahrenheit(units, _flag):
    celsius = units * 5
    return 32 + 9 * celsius // 5


def second_moment(value, count):
    return sum(value * value for _ in range(count))


def weather_native(archive, domain):
    native = []
    for side in ("before", "after"):
        statement = (archive / f"{side}.js.txt").read_text()
        driver = f"""
for (const [units, fahrenheit] of {json.dumps(domain)}) {{
    const tempC = units * 5;
    const SettingsData = {{useFahrenheit: Boolean(fahrenheit)}};
    {statement}
    console.log(tempF);
}}
"""
        process = run(["node"], input=driver, check=True, capture_output=True, text=True, timeout=5)
        native.append(tuple(map(int, process.stdout.splitlines())))
    return native


def fortio_native(archive, domain):
    go = os.getenv("INTENTFORGE_GO", "go")
    inputs = ",".join(f"{{{value},{count}}}" for value, count in domain)
    driver = """
func main() {
    for _, input := range [][2]int{INPUTS} {
        var counter Counter
        counter.RecordN(float64(input[0]), input[1])
        fmt.Printf("%.0f\\n", counter.sumOfSquares)
    }
}
""".replace("INPUTS", inputs)
    outputs = []
    with TemporaryDirectory(prefix="intentforge-fortio-") as directory:
        source = Path(directory) / "main.go"
        for side in ("before", "after"):
            excerpt = (archive / f"{side}.go.txt").read_text()
            source.write_text('package main\nimport "fmt"\n' + excerpt + driver)
            process = run([go, "run", str(source)], cwd=directory, check=True,
                          capture_output=True, text=True, timeout=75)
            outputs.append(tuple(map(int, process.stdout.splitlines())))
    return outputs


def independent_inputs(oracle, name, native_runner, expected):
    exposures = (ARCHIVES | DEVELOPMENT_ARCHIVES).keys() - {name}
    archive = DEVELOPMENT_ARCHIVES[name]
    fixture, digest = checked_manifest(DATA / f"{name}.json", archive, tuple(f"{stem}.json" for stem in sorted(exposures)))
    if fixture["partition"] != "independent-development":
        raise ValueError(f"Incorrect development partition in {name}")
    domain = tuple(product(*(range(low, high + 1) for low, high in fixture["ranges"])))
    native = native_runner(DATA / archive, domain)
    if native[1] != tuple(expected(*row) for row in domain):
        raise ValueError(f"Fixed upstream outputs differ from the independent oracle for {name}")
    changed = verify_adaptation(oracle, fixture, domain, native)
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not changed.intersection(supplied) or not changed.intersection(held):
        raise ValueError(f"{name} needs disjoint partitions exercising the defect")
    case = Case(fixture["family"], fixture["partition"], fixture["source"], fixture["reference"],
                supplied, held, fixture["entry"])
    return case, {"manifest_sha256": digest, "native_inputs": len(domain), "differing_inputs": len(changed)}


def compare(oracle, case, expected, development):
    supplied, held = (tuple(Vector(arguments=args, expected=expected(*args)) for args in rows)
                      for rows in (case.supplied, case.held))
    examples = tuple(Example(row.arguments, row.expected) for row in supplied)
    requirement = Requirement(examples=examples)
    result = {}
    for name, source in (("defect", case.before), ("control", case.reference)):
        pools = {
            "development": development(source, case.entry, examples)["candidates"],
            "profile-13": shipped(source, case.entry, examples, "examples"),
            "v2": experiment_semantic(source, case.entry, examples)["candidates"],
            "v3": experiment_contractual(source, case.entry, requirement)["candidates"],
            "v4": experiment_bounded(source, case.entry, requirement)["candidates"],
        }
        result[name] = {}
        for engine, candidates in pools.items():
            observed = outcomes(oracle, candidates, case, supplied, held)
            result[name][engine] = {"metrics": metrics(observed, name == "control", guided=True),
                                    "outcomes": observed}
    return result


def replay():
    authored_shapes = {key for _, before, after, _, _ in AUTHORED
                       for key in fingerprint({"source": before, "reference": after})}
    for stem in sorted(ARCHIVES.keys() | DEVELOPMENT_ARCHIVES.keys()):
        manifest = json.loads((DATA / f"{stem}.json").read_text())
        if authored_shapes.intersection(fingerprint(manifest)):
            raise ValueError(f"Authored development case overlaps {stem}")
    oracle = MiniCOracle()
    authored = {}
    for name, before, after, expected, engine in AUTHORED:
        supplied = tuple((value,) for value in (-4, -1, 0, 2, 4, 6))
        held = tuple((value,) for value in (-7, -2, 1, 3, 5, 8))
        case = Case(name, "authored-development", before, after, supplied, held, "f")
        authored[name] = compare(oracle, case, expected, engine)
    independent = {}
    for name, native_runner, expected in (
        ("development-dank-weather-display", weather_native, fahrenheit),
        ("development-fortio-recordn", fortio_native, second_moment),
    ):
        case, fidelity = independent_inputs(oracle, name, native_runner, expected)
        independent[name] = fidelity | compare(oracle, case, expected, experiment_affine_returns)
    return {"schema_version": 1, "authored": authored, "independently_sourced_development": independent}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    report = replay()
    if args.check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("Development math report differs.")
        print("Relational math development report reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
