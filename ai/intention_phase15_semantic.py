"""Bounded, source-bound semantic repair experiment. Uses checked static projection only."""
from dataclasses import dataclass
from itertools import combinations, islice, product
from time import monotonic

from analysis_evidence.dataflow import effects
from analysis_evidence.function_summary import analyze_program
from analysis_evidence.identity import (analysis_identity, binding_identity, block_identity,
                                        candidate_identity, source_revision)
from analysis_evidence.interprocedural import contracts
from analysis_evidence.semantic_state import binding, propagate, scalar
from analysis_evidence.source_map import SourceMap
from compiler import ast_nodes as ast
from compiler.source_location import SourceSpan
from compiler.symbol_table import SymbolKind

from .limit_diagnostics import record_limit
from .intention_candidates import Edit, apply_edits, point
from .intention_context import ContextLimit, IntentionContext, build_context, overlapping
from .intention_phase11_flow import RelationalProgress, RelationalProjection
from .intention_phase115 import BASE_PROJECTION
from .intention_phase12 import logical_analysis
from .intention_phase8 import ProjectionLimit, Term, UnsupportedProjection, edit_cost
from .intention_phase95_flow import InvalidSample, project

PROFILE = "phase15-semantic-v2"
MAX_SEEDS = 32
MAX_TRIALS = 64
MAX_CANDIDATES = 8
SECONDS = 0.70
BOUNDARY = {"<": "<=", "<=": "<", ">": ">=", ">=": ">", "==": "!=", "!=": "=="}
ARITHMETIC = {"+": ("-", "*"), "-": ("+",), "*": ("+",), "+=": ("-=", "*="), "-=": ("+=",)}


@dataclass(frozen=True, slots=True)
class Site:
    operator: str
    edit: Edit
    function: str
    evidence: str
    bindings: tuple[str, ...]


def collect(context, program, model, entry, spec):
    index = program.bindings
    ordinals = {id(row.node): row.node_id for row in context.nodes}
    summaries, _ = contracts(program, {}, program.deadline)
    sites = []
    for item in program.functions:
        function = item.function.name
        if function not in model.models:
            continue
        states, arrays = propagate(item, index, program.deadline)
        if states is None:
            raise ProjectionLimit(recorded=True)
        for block in item.flow.graph.blocks:
            if block.id not in states or block.expression is None:
                continue
            expression = block.expression
            if isinstance(expression, ast.ExpressionStatement):
                expression = expression.expression
            effect = effects(expression, index, conservative_calls=False)
            cfg = block_identity(ordinals[id(item.function)], block.id)
            bindings = tuple(binding_identity(key) for key in sorted(effect.reads | effect.writes))
            sites.extend(block_sites(context, model, item, block, expression, index, arrays,
                                     states[block.id], cfg, bindings))
        if function == entry and spec.examples:
            for trial in logical_analysis(item, states, index, arrays, spec, []):
                edit, = trial.edits
                block = next(row for row in item.flow.graph.blocks
                             if row.kind == "return" and row.expression is not None and row.expression.span == edit.span)
                sites.append(Site("logical_empty_return", edit, function,
                                  block_identity(ordinals[id(item.function)], block.id), ()))
        summary = summaries[function]
        if not summary["effects_unknown"]:
            sites.extend(call_sites(context, item, index, model, ordinals[id(item.function)]))
    return sorted(set(sites), key=lambda site: (site.edit.span.start.offset, site.operator, site.edit.replacement))


def block_sites(context, model, item, block, expression, index, arrays, state, cfg, bindings):
    function = item.function.name

    def site(operator, span, replacement):
        return Site(operator, Edit(span, replacement), function, cfg, bindings)

    if isinstance(expression, ast.BinaryExpression) and block.kind in {"branch", "loop_header"}:
        replacement = BOUNDARY.get(expression.operator)
        token = model.operator_span(expression)
        if replacement and token and not (block.kind == "loop_header" and expression.operator in {"==", "!="}):
            yield site("loop_boundary" if block.kind == "loop_header" else "branch_condition", token, replacement)
    if block.kind == "return" and isinstance(expression, ast.ArrayAccess):
        key, position = binding(index, expression.array), scalar(expression.index)
        if key in arrays and type(position) is int and (key, position) not in state.must:
            for cell in range(arrays[key]):
                if (key, cell) in state.must:
                    yield site("initialized_array_cell", expression.index.span, str(cell))
    if isinstance(expression, ast.VariableDeclaration):
        key = index.declaration(expression)
        read_after = any(key in item.flow.effects[use].reads
                         and any(origin.site == block.id for origin in item.flow.use_defs(use, key))
                         for use in item.reachable)
        if expression.type_name == "int" and read_after:
            value = scalar(expression.initializer)
            for constant in (-1, 0, 1):
                if expression.initializer is None:
                    tokens = [tok for tok in context.parsed.tokens if tok.span.end.offset <= expression.span.end.offset]
                    end = tokens[-1] if tokens else None
                    if end and end.lexeme == ";":
                        yield site("scalar_initialization", point(end.span.start), f" = {constant}")
                elif type(value) is int and value != constant:
                    yield site("scalar_initialization", expression.initializer.span, str(constant))
    if isinstance(expression, ast.Assignment) and expression.operator in ARITHMETIC:
        key = binding(index, expression.target)
        in_loop = any(row.kind == "loop_header" and row.syntax.body.span.start.offset <= expression.span.start.offset
                      and expression.span.end.offset <= row.syntax.body.span.end.offset for row in item.flow.graph.blocks)
        if key and in_loop and any(key in item.flow.effects[use].reads and
                                   any(origin.site == block.id for origin in item.flow.use_defs(use, key))
                                   for use in item.reachable):
            token = next((tok.span for tok in context.parsed.tokens if tok.lexeme == expression.operator
                          and expression.target.span.end.offset <= tok.span.start.offset < expression.value.span.start.offset), None)
            if token:
                for replacement in ARITHMETIC[expression.operator]:
                    yield site("accumulator_update", token, replacement)
    if block.kind == "loop_latch" and isinstance(expression, ast.UpdateExpression):
        if binding(index, expression.operand):
            yield site("loop_progress", expression.span,
                       context.text(expression.span).replace(expression.operator, "--" if expression.operator == "++" else "++", 1))
    if block.kind == "return" and isinstance(expression, ast.BinaryExpression):
        token = model.operator_span(expression)
        if token:
            for replacement in ARITHMETIC.get(expression.operator, ()):
                yield site("return_arithmetic", token, replacement)
        if expression.operator in {"+", "-", "*", "/", "%"}:
            for operand in (expression.left, expression.right):
                value = scalar(operand)
                if type(value) is int and -16 <= value <= 16:
                    for delta in (-1, 1):
                        yield site("return_constant", operand.span, f"({value + delta})")


def call_sites(context, item, index, model, function_ordinal):
    function = item.function.name
    for block in item.flow.graph.blocks:
        node = block.expression
        if block.kind != "return" or block.id not in item.reachable or not isinstance(node, ast.FunctionCall):
            continue
        if not isinstance(node.callee, ast.Identifier) or node.callee.name not in model.models:
            continue
        cfg = block_identity(function_ordinal, block.id)
        if node.callee.name == function:
            for arg, parameter in zip(node.arguments, item.function.parameters, strict=True):
                if (isinstance(arg, ast.BinaryExpression) and arg.operator in {"+", "-"}
                        and binding(index, arg.left) == index.declaration(parameter)
                        and type(scalar(arg.right)) is int and scalar(arg.right) > 0):
                    token = model.operator_span(arg)
                    if token:
                        yield Site("recursive_progress", Edit(token, "-" if arg.operator == "+" else "+"),
                                   function, cfg, (binding_identity(index.declaration(parameter)),))
        elif len(node.arguments) == 2 and all(isinstance(arg, ast.Identifier) for arg in node.arguments):
            first, second = node.arguments
            a, b = (index.identifiers.get(id(arg)) for arg in (first, second))
            if a and b and a.id != b.id and a.kind in {SymbolKind.PARAMETER, SymbolKind.VARIABLE} and a.type == b.type:
                # Replace both arguments as one atomic edit.
                span = SourceSpan(first.span.start, second.span.end)
                yield Site("argument_order", Edit(span, f"{b.name}, {a.name}"), function, cfg,
                           (binding_identity(a.id), binding_identity(b.id)))


@dataclass(frozen=True, slots=True)
class Constraints:
    examples: tuple


class SemanticProjection(RelationalProjection):
    """Admit a direct scalar countdown using the existing CFG evaluator."""
    def __init__(self, context, program):
        super().__init__(context, program, BASE_PROJECTION)
        self.countdowns = {}

    def prepare(self, name):
        item = self.functions.get(name)
        if item:
            body = item.function.body.statements
            if len(body) == 2 and isinstance(body[0], ast.IfStatement) and not body[0].else_branch:
                guard, tail = body
                base = self.return_statement(guard.then_branch)
                call = tail.value if isinstance(tail, ast.ReturnStatement) else None
                if (base is not None and isinstance(base.value, (ast.Literal, ast.Identifier))
                        and isinstance(call, ast.FunctionCall) and isinstance(call.callee, ast.Identifier)
                        and call.callee.name == name and isinstance(guard.condition, ast.BinaryExpression)
                        and guard.condition.operator in {"<", "<="} and type(scalar(guard.condition.right)) is int):
                    parameter = binding(self.bindings, guard.condition.left)
                    keys = [self.bindings.declaration(node) for node in item.function.parameters]
                    if (parameter in keys and len(keys) == len(call.arguments)
                            and (isinstance(base.value, ast.Literal) or binding(self.bindings, base.value) in keys)):
                        position = keys.index(parameter)
                        step = call.arguments[position]
                        if (isinstance(step, ast.BinaryExpression) and step.operator in {"+", "-"}
                                and binding(self.bindings, step.left) == parameter
                                and type(scalar(step.right)) is int and scalar(step.right) > 0
                                and all(i == position or binding(self.bindings, arg) == key
                                        for i, (arg, key) in enumerate(zip(call.arguments, keys, strict=True)))):
                            self.countdowns[name] = (position, id(call))
                            return
        super().prepare(name)

    def call_term(self, node, name, args):
        if self.compiling and name == self.compiling[-1] and self.countdowns.get(name, (None, None))[1] == id(node):
            return Term("helper", args, value=name)
        return super().call_term(node, name, args)


class SemanticProgress(RelationalProgress):
    def enter(self, name, values, parent):
        countdown = self.model.countdowns.get(name)
        if countdown and parent and parent[0] == name:
            i, _ = countdown
            if values[i] >= parent[1][i]:
                raise InvalidSample("RECURSION_DID_NOT_DESCEND")
        return super().enter(name, values, parent)


def checked_values(model, entry, vectors, *, strict):
    return [project(model, entry, args, observer=SemanticProgress(model, strict=strict)).value for args in vectors]


def select_models(context, entry, deadline, projection=SemanticProjection):
    analyzed = analyze_program(context, deadline)
    if analyzed.status != "AVAILABLE":
        raise ProjectionLimit(recorded=True)
    model = projection(context, analyzed)
    model.compile(entry)
    return analyzed, model


def compatible_pair(a, b):
    left, right = a.edit.span, b.edit.span
    return left.start.offset != right.start.offset and not overlapping(left, right)


def experiment_semantic(source, entry, examples, *, pairs=True, allowed=None):
    return search(source, entry, examples, pairs=pairs, allowed=allowed)


def search(source, entry, examples, *, pairs=True, allowed=None, profile=PROFILE,
           augment=None, augment_pairs=None, valid_input=None, pinned_inputs=(), specification_id=None,
           prepared: IntentionContext | None = None, model_for=select_models, values_for=checked_values,
           seconds=SECONDS):
    revision = source_revision(source)
    report = {"profile": profile, "revision": revision, "trials": 0, "candidates": [], "probes": [],
              "hypotheses": [], "decision": "ABSTAIN"}
    deadline = monotonic() + seconds
    try:
        context = prepared if prepared is not None and prepared.source == source else build_context(source)
    except (ContextLimit, RecursionError):
        record_limit("projection_limit", "source_context")
        return report | {"status": "analysis_limited"}
    if not context.compiler_valid:
        return report | {"status": "compiler_invalid"}
    functions = context.parsed.ast.functions
    function = next((row for row in functions if row.name == entry), None)
    if entry is None and len(functions) == 1:
        function = functions[0]
    if function is None or len(function.parameters) > 3 or function.return_type not in {"int", "bool"}:
        return report | {"status": "unsupported_signature", "clarification": "Select a supported scalar entry function."}
    entry = function.name
    unique = {}
    required_types = tuple({"int": int, "bool": bool}.get(param.type_name) for param in function.parameters)
    return_type = {"int": int, "bool": bool}[function.return_type]
    for row in examples:
        if (len(row.args) != len(required_types) or any(type(value) is not kind for value, kind in zip(row.args, required_types))
                or type(row.expected_return) is not return_type):
            return report | {"status": "unsupported_types"}
        if row.args in unique and (type(unique[row.args]) is not type(row.expected_return) or unique[row.args] != row.expected_return):
            return report | {"status": "contradictory_examples"}
        unique[row.args] = row.expected_return
    if examples and len(unique) < 2:
        return report | {"status": "insufficient_examples", "clarification": "Supply at least two distinct expected results."}
    expected = list(unique.values())
    requirements = "typed_examples" if examples else "code_only"
    evidence_id = [entry, requirements, list(unique.items())]
    if specification_id is not None:
        evidence_id.append(specification_id)
    report["analysis"] = analysis_identity(revision, profile, evidence_id)
    report["entry"] = entry
    if examples:
        report["vectors"] = [{"arguments": args, "expected": want} for args, want in unique.items()]
    try:
        program, projection = model_for(context, entry, deadline)
        if examples:
            original = values_for(projection, entry, unique, strict=False)
            if original == expected and all(type(value) is return_type for value in original):
                return report | {"status": "constraints_already_agree"}
        sites = collect(context, program, projection, entry, Constraints(examples))
        if augment:
            sites.extend(augment(context, program, projection))
        coordinated = augment_pairs(context, program, projection) if augment_pairs and pairs else ()
    except UnsupportedProjection:
        return report | {"status": "unsupported_domain"}
    except ProjectionLimit:
        return report | {"status": "analysis_limited"}
    mapper = SourceMap(source, "main.mc")
    if allowed is not None:
        sites = [site for site in sites if site.operator in allowed]
    # Round-robin across operator families keeps one dense expression from crowding out other evidence.
    groups = {}
    for site in sites:
        groups.setdefault(site.operator, []).append(site)
    seeds = [group[level] for level in range(MAX_SEEDS) for group in groups.values() if level < len(group)][:MAX_SEEDS]
    for site in seeds[:12]:
        identity = analysis_identity(report["analysis"], site.operator,
                                     [site.edit.span.start.offset, site.edit.replacement])
        report["hypotheses"].append({"id": identity, "operator": site.operator, "requirement_origin": requirements,
                                     "function": site.function, "span": mapper.span(site.edit.span).model_dump(),
                                     "evidence": [site.evidence, *site.bindings], "validation": "untested",
                                     "missing": ["expected_outputs"] if not examples else [],
                                     "assumptions": ["checked_projection"], "contradictions": []})
    if not examples:
        return report | {"status": "insufficient_examples",
                         "clarification": "Supply distinct inputs and expected outputs to assess these tentative alternatives."}
    choices = [(site,) for site in seeds]
    choices.extend((a, b) for a, b in coordinated if compatible_pair(a, b)
                   and (allowed is None or a.operator in allowed and b.operator in allowed))
    if pairs:
        choices.extend((a, b) for a, b in combinations(seeds, 2) if compatible_pair(a, b))
    accepted, seen = [], set()
    limited = len(sites) > len(seeds)
    if limited:
        record_limit("search_budget", "seed_cap")
    for bundle in choices:
        if monotonic() >= deadline:
            record_limit("analysis_deadline", "candidate_search")
            limited = True
            break
        if report["trials"] >= MAX_TRIALS or len(accepted) >= MAX_CANDIDATES:
            record_limit("search_budget", "trial_cap" if report["trials"] >= MAX_TRIALS else "candidate_cap")
            limited = True
            break
        report["trials"] += 1
        edits = tuple(site.edit for site in bundle)
        revised_source = apply_edits(source, edits)
        if revised_source in seen:
            continue
        seen.add(revised_source)
        try:
            revised = build_context(revised_source)
            if not revised.compiler_valid:
                continue
            _, candidate = model_for(revised, entry, deadline)
            values = values_for(candidate, entry, unique, strict=True)
        except ProjectionLimit:
            limited = True
            continue
        except (ContextLimit, UnsupportedProjection):
            continue
        if values != expected or any(type(value) is not type(want) for value, want in zip(values, expected, strict=True)):
            continue
        revised_digest = source_revision(revised_source)
        key = candidate_identity(revision, revised_digest)
        record = {"id": key, "source": revised_source, "revision": revised_digest, "cost": sum(edit_cost(context, edit) for edit in edits),
                  "helpers": len(candidate.models) - 1, "supplied": len(unique), "validation": "compiler_valid_and_static_agreement",
                  "edits": [{"span": mapper.span(site.edit.span).model_dump(), "replacement": site.edit.replacement,
                             "action": site.operator, "function": site.function, "evidence": [site.evidence, *site.bindings]}
                            for site in bundle]}
        accepted.append((record, candidate))
    report["candidates"] = [record for record, _ in accepted]
    if len(accepted) > 1 and (pinned_inputs or all(param.type_name == "int" for param in function.parameters)):
        defaults = islice(product((0,1,2,-1,3,-2), repeat=len(function.parameters)), 36)
        probe_inputs = dict.fromkeys((*pinned_inputs, *defaults))
        for args in probe_inputs:
            if args in unique or (valid_input is not None and not valid_input(args)):
                continue
            if monotonic() >= deadline:
                record_limit("analysis_deadline", "separating_probes")
                break
            if len(report["probes"]) == 4:
                record_limit("search_budget", "probe_cap")
                break
            try:
                predictions = {row["id"]: values_for(model, entry, (args,), strict=True)[0] for row, model in accepted}
            except (ProjectionLimit, UnsupportedProjection):
                break
            if len({value for value in predictions.values() if value is not None}) > 1:
                report["probes"].append({"arguments": args, "static_predictions": predictions})
    if report["probes"]:
        report["clarification"] = "Supply the expected result for a distinguishing input."
    return report | {"status": "analysis_limited" if limited else "multiple" if len(accepted)>1
                     else "compatible" if accepted else "no_compatible_edit"}
