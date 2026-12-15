"""Read-only finite arithmetic experiment built on the existing semantic projection."""
from itertools import combinations, islice, product
from time import monotonic

from analysis_evidence.function_summary import analyze_program
from analysis_evidence.identity import candidate_identity, source_revision
from analysis_evidence.interprocedural import contracts, scalar_helpers
from analysis_evidence.source_map import SourceMap

from .intention_candidates import apply_edits
from .intention_context import build_context
from .limit_diagnostics import record_limit
from .intention_phase8 import ProjectionLimit, Projector, UnsupportedProjection, edit_cost, project_changes

PROFILE = "phase15-bounded-arithmetic-v1"
COMPONENTS = frozenset({"arithmetic", "interprocedural"})
MAX_TRIALS = 160
MAX_CANDIDATES = 8
MAX_SINGLE = 48


def features(row):
    """Features use the requested patch and supplied evidence only."""
    return {"sites": len(row["edits"]), "cost": row["cost"], "helpers": row["helpers"],
            "op": sum(edit["action"] == "operation" for edit in row["edits"]),
            "constant": sum(edit["action"] == "literal" for edit in row["edits"]),
            "supplied": row["supplied"]}


def experiment(source, entry, examples, *, pairs=True):
    """Satisfies supplied integer examples only, with compiler validation after substitution."""
    revision = source_revision(source)
    context = build_context(source)
    mapper = SourceMap(source, "main.mc")
    answer = {"profile": PROFILE, "revision": revision, "trials": 0, "candidates": [], "probes": []}
    if not context.compiler_valid:
        return answer | {"status": "compiler_invalid"}
    if len({row.args for row in examples}) < 2:
        return answer | {"status": "insufficient_examples"}
    unique = {}
    for example in examples:
        if any(type(value) is not int for value in (*example.args, example.expected_return)):
            return answer | {"status": "unsupported_types"}
        if example.args in unique and unique[example.args] != example.expected_return:
            return answer | {"status": "contradictory_examples"}
        unique[example.args] = example.expected_return
    fn = next((row for row in context.parsed.ast.functions if row.name == entry), None)
    if fn is None or len(fn.parameters)>3 or any(len(row.args)!=len(fn.parameters) for row in examples):
        return answer | {"status":"unsupported_signature"}
    program = analyze_program(context, monotonic()+.35)
    if program.status != "AVAILABLE":
        return answer | {"status": "analysis_limited"}
    summaries, _ = contracts(program, {}, program.deadline)
    helpers = scalar_helpers(program, summaries, program.deadline)
    projector = Projector(context, program, summaries, helpers, COMPONENTS)
    try:
        formula = projector.build(entry,len(fn.parameters))
    except ProjectionLimit:
        return answer | {"status": "analysis_limited"}
    except UnsupportedProjection:
        return answer | {"status": "unsupported_domain"}
    original = [project_changes(formula, row.args, ()) for row in examples]
    if None in original:
        return answer | {"status": "unsupported_checked_arithmetic"}
    if original == [row.expected_return for row in examples]:
        return answer | {"status":"constraints_already_agree"}

    def width(change):
        return edit_cost(context, change.edit)

    edits = sorted(formula.changes, key=lambda change: (width(change),change.edit.span.start.offset,change.edit.replacement))[:MAX_SINGLE]
    alternatives = [(change,) for change in edits]
    if pairs:
        alternatives += [(a,b) for a,b in combinations(edits,2)
                         if a.origin!=b.origin and (a.edit.span.end.offset<=b.edit.span.start.offset
                                                   or b.edit.span.end.offset<=a.edit.span.start.offset)]
    winners, checked = [], set()
    exhausted = False
    for changes in alternatives:
        if answer["trials"] >= MAX_TRIALS:
            record_limit("search_budget", "arithmetic_trials")
            exhausted = True
            break
        if monotonic() >= program.deadline:
            record_limit("analysis_deadline", "arithmetic_search")
            exhausted = True
            break
        answer["trials"] += 1
        if not all(project_changes(formula,row.args,changes)==row.expected_return for row in examples):
            continue
        try:
            candidate = apply_edits(source,tuple(row.edit for row in changes))
        except ValueError:
            continue
        if candidate in checked:
            continue
        checked.add(candidate)
        if not build_context(candidate).compiler_valid:
            continue
        key=candidate_identity(revision,source_revision(candidate))
        winners.append(({"id":key,"source":candidate,"cost":sum(width(row) for row in changes),"helpers":len(formula.helpers),
                         "supplied":len(examples),"edits":[{"span":mapper.span(row.edit.span).model_dump(),
                               "replacement":row.edit.replacement,"action":row.action} for row in changes],
                         "validation":"compiler_valid_and_static_agreement"},changes))
        if len(winners)>=MAX_CANDIDATES:
            record_limit("search_budget", "arithmetic_candidates")
            exhausted=True
            break
    answer["candidates"]=[row for row,_ in winners]
    if len(winners)>1:
        for args in islice(product((-2,-1,0,1,2,3),repeat=len(fn.parameters)),48):
            if monotonic() >= program.deadline:
                record_limit("analysis_deadline", "arithmetic_probes")
                break
            if len(answer["probes"]) == 4:
                record_limit("search_budget", "arithmetic_probes")
                break
            if args in unique:
                continue
            outcomes = {row["id"]:project_changes(formula,args,changes) for row,changes in winners}
            if len({v for v in outcomes.values() if v is not None})>1:
                answer["probes"].append({"arguments":args,"static_predictions":outcomes})
    return answer | {"status": "analysis_limited" if exhausted else "multiple" if len(winners)>1
                     else "compatible" if winners else "no_compatible_edit"}
