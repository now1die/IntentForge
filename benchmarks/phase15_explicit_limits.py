"""Explicit mathematical requirements and observed limits on existing final pairs."""
import argparse
from collections import Counter
import json

from ai.intention_context import Example, Requirement, build_context
from compiler.ast_nodes import ReturnStatement
from ai.limit_diagnostics import capture_limits
from vm.behavioral_executor import MiniCOracle

from .phase15_final_supplement import CONTRACTS, ENGINES, evaluate, fixture
from .phase15_evaluate import shipped
from .phase15_paired_review import COHORTS, COHORT_LABELS, DEFAULT, ROOT, V4, V4_ARCHIVES, V4_COHORT_LABELS, case_pair
from .phase15_semantic_evaluate import matches, metrics, outcomes, vectors

REPORT = ROOT / "reports" / "phase15-final-explicit-limits-v2.json"
PREVIOUS = ROOT / "reports" / "phase15-final-explicit-limits-v1.json"
ADDITIONAL = {
    "semantic-v2": [
        CONTRACTS["contractual-v3"],
        ("documented-toolz-iterator-accumulation-v2",
         "10000 * (100 + start) + 100 * (2 * start + step) + 3 * start + 3 * step",
         "Pack all three sums of the arithmetic progression, regardless of iterable representation"),
        ("documented-yup-iso-milliseconds-v2", "1000 * second + 100 * hundreds + tail",
         "Interpret exactly three fractional digits as milliseconds with either separator"),
        ("documented-arrow-reflected-time-difference-v2", "60 * (left - 15 * west - (right - 15 * east))",
         "Subtract the two UTC offsets in left-to-right order and convert minutes to seconds"),
    ],
    "contractual-v3": [
        ("documented-sdl-scissor-edges-v3", "16 * (x + width - 1) + y + height - 1",
         "Pack the inclusive terminal pixel in both dimensions"),
        ("documented-three-keyframe-origin-v3", "128 * (base + offset) * scale + (base + 5 + offset) * scale",
         "Translate and rescale both observed keyframes, including the first"),
        ("documented-processing-stack-lines-v3",
         "(mask / 2) * (second - 1) + (1 - mask / 2) * ((mask % 2) * first - 1)",
         "Use the last sketch frame indicated by the two-bit mask and convert to a zero-based line"),
        ("documented-gnucash-fiscal-quarter-v3", "month - (12 + month - fiscal) % 3 + 2 * ending",
         "Anchor fiscal quarters at the fiscal start month, with an optional end-month offset"),
        ("documented-openttd-road-snow-v3",
         "(shape == 0 && base > snowline) || (shape != 0 && base + shape - 1 > snowline)",
         "Compare the effective flat or sloped road height against the snowline"),
    ],
    V4: [
        ("documented-tennis-round-robin-v4",
         "16 * ((slot + players - 2) / (players - 1)) * (1 + (players - 1 + slot - round) % (players - 1))"
         " + 1 + (2 * (players - 1) - slot - round) % (players - 1)",
         "Pack the pinned player at slot zero and the two circle rotations in subsequent slots"),
        ("documented-pretty-ms-minute-rollover-v4",
         "100 * (minute + (second + (fraction + 499) / 1000) / 60) + (second + (fraction + 499) / 1000) % 60",
         "Round fractional seconds above one half and carry a completed minute into the minute field"),
    ],
}
SCOPE = ("Mathematical expressions are based on documented upstream semantics on previously exposed cases. "
         "Both engines receive the same expression and original supplied inputs; held-out inputs are only scored.")
KINDS = {"analysis_deadline", "search_budget", "projection_limit"}


def entry_function(context, entry):
    return next(fn for fn in context.parsed.ast.functions if fn.name == entry)


def unscored(case):
    for source in (case.before, case.reference):
        context = build_context(source)
        function = entry_function(context, case.entry)
        returns = [row for row in context.nodes
                   if isinstance(row.node, ReturnStatement)
                   and function.span.start.offset <= row.node.span.start.offset < function.span.end.offset]
        if len(returns) != 1:
            return "no_shared_single_return_target"
    return "no_registered_single_expression"


def check_expression(oracle, case, expression, supplied, held):
    # Validate the contract on entry values. The engines still evaluate it at the
    # source-local target, where a reassigned parameter can produce a conflict.
    fn = entry_function(build_context(case.reference), case.entry)
    parameters = ", ".join(f"{arg.type_name} {arg.name}" for arg in fn.parameters)
    source = f"{fn.return_type} {fn.name}({parameters}) {{ return {expression}; }}"
    if not all(matches(oracle, source, case.entry, part) for part in (supplied, held)):
        raise ValueError(f"Explicit expression disagrees with reference vectors for {case.partition}")


def explicit(oracle, profile, case, expression, rationale, manifest, supplied, examples):
    if set(case.supplied) & set(case.held):
        raise ValueError(f"Explicit contract input partitions overlap for {case.partition}")
    held = vectors(oracle, case, case.held)
    check_expression(oracle, case, expression, supplied, held)
    rows = []
    for side, source in (("defect", case.before), ("control", case.reference)):
        for engine in (profile, DEFAULT):
            if engine == DEFAULT:
                pool = shipped(source, case.entry, examples, "explicit", expression)
                status = "evaluated"
            elif engine in ENGINES:
                result = ENGINES[engine](source, case.entry, Requirement(
                    function=case.entry, return_expression=expression, examples=examples))
                pool, status = result["candidates"], result["status"]
            else:
                rows.append({"side": side, "engine": engine, "status": "unsupported_explicit_contract"})
                continue
            scored = outcomes(oracle, pool, case, supplied, held)
            rows.append({"side": side, "engine": engine, "status": status,
                         "metrics": metrics(scored, side == "control", guided=True)})
    return {"case": case.partition, "upstream": manifest.get("fix", manifest.get("repository")),
            "expression": expression, "rationale": rationale, "supplied": len(supplied), "held": len(held), "rows": rows}


def replay(measure_limits=False):
    oracle = MiniCOracle()
    result = {}
    for profile, files in (COHORTS | {V4: V4_ARCHIVES}).items():
        cohort_labels = V4_COHORT_LABELS if profile == V4 else COHORT_LABELS
        definitions = {name: (expr, note) for name, expr, note in (CONTRACTS[profile], *ADDITIONAL[profile])}
        contracts, excluded, measurements = [], {}, {}
        for case_id in files:
            manifest, _ = case_pair(case_id, cohort_labels)
            case = fixture(manifest, case_id)
            if case_id not in definitions:
                excluded[case_id] = unscored(case)
                if not measure_limits:
                    continue
            supplied = vectors(oracle, case, case.supplied)
            examples = tuple(Example(row.arguments, row.expected) for row in supplied)
            if case_id in definitions:
                contracts.append(explicit(oracle, profile, case, *definitions[case_id], manifest, supplied, examples))
            if not measure_limits:
                continue
            for mode, offered in (("examples", examples), ("code_only", ())):
                for engine in (profile, DEFAULT):
                    stats = measurements.setdefault(mode, {}).setdefault(engine, {"calls": 0, "events": Counter()})
                    for source in (case.before, case.reference):
                        with capture_limits() as events:
                            evaluate(engine, source, case.entry, offered)
                        stats["calls"] += 1
                        stats["events"].update(event.kind + "/" + event.code for event in events)
        if len(contracts) != len(definitions):
            raise ValueError(f"Contract case is outside {profile}")
        result[profile] = {"contracts": contracts, "excluded": excluded, "limits": measurements}
    return {"version": 2, "scope": SCOPE, "profiles": result}


def check():
    saved = json.loads(REPORT.read_text())
    fresh = replay()
    previous = json.loads(PREVIOUS.read_text())
    for profile, row in saved["profiles"].items():
        current = {contract["case"]: contract for contract in row["contracts"]}
        if any(current.get(contract["case"]) != contract for contract in previous["profiles"][profile]["contracts"]):
            raise ValueError(f"Archived explicit outcomes changed for {profile}")
        measures = row.pop("limits")
        if measures.keys() != {"examples", "code_only"}:
            raise ValueError("Missing limit-replay mode")
        for by_engine in measures.values():
            if by_engine.keys() != {profile, DEFAULT}:
                raise ValueError("Missing limit-replay profile")
            for stats in by_engine.values():
                if stats["calls"] != 40 or any(key.split("/", 1)[0] not in KINDS or not 0 < count <= stats["calls"]
                                              for key, count in stats["events"].items()):
                    raise ValueError("Invalid measured limit counts")
        row["limits"] = {}
    if saved != fresh:
        raise SystemExit("Explicit contract cohort replay differs.")
    print("Explicit contract cohort replay reproduced. Measured limit coverage validated.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    if parser.parse_args().check:
        check()
    else:
        print(json.dumps(replay(measure_limits=True), indent=2, sort_keys=True))
