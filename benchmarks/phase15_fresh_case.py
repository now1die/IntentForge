"""Apply the same frozen v3 scoring policy to pinned documented pairs."""
from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_context import Example, Requirement
from ai.intention_phase15_contractual import experiment_contractual

from .phase15_evaluate import shipped
from .phase15_semantic_evaluate import metrics, outcomes


EXTERNAL_SELECTION_ARCHIVES = (
    "external-selection-commons-lang-range.json",
    "external-selection-ethiocal-new-year.json",
    "external-selection-openimageio-negative-floor.json",
    "external-selection-click-eta-rounding.json",
    "external-selection-psychopy-earlier-trial.json",
    "external-selection-etxt-alignment.json",
)

V3_EXPOSURES = (
    "manifest-v1.json", "documented-v1.json", "documented-extension-v2.json",
    "documented-prime-cache-v2.json", "documented-bit-width-v2.json", "documented-tick-difference-v3.json",
    *EXTERNAL_SELECTION_ARCHIVES,
)


def verify_adaptation(oracle, fixture, domain, native_outputs):
    """Require per-input agreement for both pinned source revisions."""
    for field, outputs in zip(("source", "reference"), native_outputs, strict=True):
        vectors = tuple(Vector(arguments=args, expected=result)
                        for args, result in zip(domain, outputs, strict=True))
        for offset in range(0, len(vectors), 8):
            batch = vectors[offset:offset + 8]
            verdict = oracle.verify(fixture[field], fixture["entry"], batch, ExecutionLimits())
            if len(verdict.observations) != len(batch) or verdict.status != Status.MATCHES_SUPPLIED_TESTS:
                raise ValueError(f"Mini-C adaptation differs in {field} at batch {offset}")
    return {args for args, original, repaired in zip(domain, *native_outputs, strict=True) if original != repaired}


def score_v3_case(oracle, case, expected):
    supplied_vectors, held_vectors = (
        tuple(Vector(arguments=args, expected=expected(args)) for args in partition)
        for partition in (case.supplied, case.held)
    )
    rows = []
    for cohort, source in (("documented-defects", case.before), ("correct-controls", case.reference)):
        original_verdict = oracle.verify(source, case.entry, supplied_vectors, ExecutionLimits()).status
        for mode, offered in (("examples", supplied_vectors), ("code_only", ())):
            examples = tuple(Example(row.arguments, row.expected) for row in offered)
            experimental = experiment_contractual(source, case.entry, Requirement(examples=examples) if examples else None)
            pools = {"contractual-v3": experimental["candidates"],
                     "shipped-13": shipped(source, case.entry, examples, mode)}
            observed = {name: outcomes(oracle, pool, case, offered, held_vectors) for name, pool in pools.items()}
            rows.append({"cohort": cohort, "mode": mode, "original_supplied": original_verdict.value,
                         "status": {"contractual-v3": experimental["status"]}, "outcomes": observed,
                         "profiles": {name: metrics(pool, cohort == "correct-controls", guided=bool(offered))
                                      for name, pool in observed.items()}})
    return rows
