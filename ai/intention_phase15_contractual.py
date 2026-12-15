"""Opt-in semantic v3. Checked finite observations and explicit source-local contracts."""
from itertools import product
from time import monotonic

from analysis_evidence.identity import analysis_identity, binding_identity, block_identity, candidate_identity, source_revision
from analysis_evidence.source_map import SourceMap
from compiler import ast_nodes as ast
from compiler.symbol_table import SymbolKind

from .intention_candidates import Edit, apply_edits
from .intention_context import ContextLimit, ast_children, build_context
from .intention_phase15_semantic import SECONDS, Site, checked_values, search, select_models
from .limit_diagnostics import record_limit
from .intention_phase8 import ProjectionLimit, UnsupportedProjection, edit_cost
from .intention_requirements import InvalidRequirement, resolve_targets
from .specification import InvalidSpecification, includes_input, specification, typed

PROFILE = "phase15-contractual-v3"
COMPARISONS = ("<", "<=", ">", ">=", "==", "!=")
MAX_EXTRA_SITES = 96


def extra_sites(context, program, model):
    """Enumerate typed operators and available reaching definitions at return sites."""
    bindings = program.bindings
    ordinals = {id(row.node): row.node_id for row in context.nodes}
    result = []
    for item in program.functions:
        function = item.function
        if function.name not in model.models:
            continue
        for block in item.flow.graph.blocks:
            if block.id not in item.reachable or block.kind not in {"return", "branch", "loop_header"}:
                continue
            expression = block.expression
            if expression is None:
                continue
            cfg = block_identity(ordinals[id(function)], block.id)
            stack = [expression]
            while stack:
                node = stack.pop()
                if isinstance(node, ast.BinaryExpression):
                    token = model.operator_span(node)
                    children = (node.left, node.right)
                    kinds = tuple(context.semantic.expression_types.get(id(child)) for child in children)
                    operators = COMPARISONS if all(kind and kind.display() == "int" for kind in kinds) else ()
                    if node.operator in {"&&", "||"}:
                        operators = ("&&", "||")
                    if token and node.operator in operators:
                        keys = tuple(dict.fromkeys(binding_identity(symbol.id) for child in children
                                                   if (symbol := bindings.identifiers.get(id(child)))))
                        result.extend(Site("comparison_operator", Edit(token, operator), function.name, cfg, keys)
                                      for operator in operators if operator != node.operator)
                stack.extend(child for _, child in ast_children(node))
            countdown = model.countdowns.get(function.name)
            if (countdown and isinstance(expression, ast.FunctionCall) and id(expression) == countdown[1]):
                step = expression.arguments[countdown[0]]
                amount = step.right.value
                key = bindings.declaration(function.parameters[countdown[0]])
                for change in (-1, 1):
                    if 1 <= amount + change <= 16:
                        result.append(Site("recursive_stride", Edit(step.right.span, str(amount + change)),
                                           function.name, cfg, (binding_identity(key),)))
            if block.kind == "return" and isinstance(expression, ast.Identifier):
                current = bindings.identifiers.get(id(expression))
                if current:
                    visible = context.visible_at(expression.span.start.offset)
                    for name, symbol in sorted(visible.items()):
                        if symbol.id == current.id or symbol.type != current.type or symbol.id in bindings.globals:
                            continue
                        if symbol.kind not in {SymbolKind.PARAMETER, SymbolKind.VARIABLE}:
                            continue
                        origins = item.flow.use_defs(block.id, symbol.id)
                        if origins:
                            result.append(Site("return_dependency", Edit(expression.span, name), function.name, cfg,
                                               (binding_identity(current.id), binding_identity(symbol.id))))
            if len(result) >= MAX_EXTRA_SITES:
                return result[:MAX_EXTRA_SITES]
    return result


def report_for(source, profile):
    return {"profile": profile, "revision": source_revision(source), "trials": 0, "decision": "ABSTAIN",
            "candidates": [], "hypotheses": [], "probes": [], "partial_observations": []}


def inputs_for(spec):
    def valid(args):
        return (len(args) == len(spec.parameters) and includes_input(spec.bounds, args)
                and all(typed(arg, kind) for arg, (_, kind) in zip(args, spec.parameters, strict=True)))
    axes = []
    for position, (_, kind) in enumerate(spec.parameters):
        axis = spec.bounds[position] if spec.bounds else None
        if kind == "bool":
            axes.append((False, True))
        elif axis is not None:
            axes.append(tuple(dict.fromkeys((axis.minimum, (axis.minimum + axis.maximum) // 2, axis.maximum))))
        else:
            axes.append((0, 1, -1))
    return valid, tuple(dict.fromkeys((*spec.partial, *product(*axes))))


def projected(context, spec, deadline, supplied, *, strict):
    _, model = select_models(context, spec.function, deadline)
    return checked_values(model, spec.function, supplied, strict=strict)


def observe_partial(context, spec, report, deadline):
    if not spec.partial:
        return
    try:
        values = projected(context, spec, deadline, spec.partial, strict=False)
    except (UnsupportedProjection, ProjectionLimit):
        values = [None] * len(spec.partial)
    report["partial_observations"] = [{"arguments": args, "original_static_prediction": value}
                                      for args, value in zip(spec.partial, values, strict=True)]


def check_contract(context, spec, report, deadline, *, project_values=projected, check_domain=None):
    targets, notes = resolve_targets(context, enhanced=True, generalized=True)
    if not targets or any("no unique location" in note for note in notes):
        report["clarification"] = "Select a unique return or condition, or state an explicit Mini-C expression."
        return "unresolved_contract"
    mismatch = [target for target in targets if not target.matches]
    supplied = [row.args for row in spec.examples]
    if not mismatch:
        if supplied:
            try:
                values = project_values(context, spec, deadline, supplied, strict=True)
            except UnsupportedProjection:
                return "unsupported_domain"
            if not agrees(values, spec.examples):
                return "contract_conflicts_with_examples"
        if check_domain:
            domain_status = check_domain(context, spec, report, deadline)
            if domain_status:
                return domain_status
        return "contract_structure_matches"
    if any(target.observed is None for target in mismatch):
        return "unsupported_contract_target"
    context_map = SourceMap(context.source, "main.mc")
    edits = tuple(Edit(target.observed.span, f"({target.expected_source})") for target in mismatch)
    report["trials"] = 1
    new_source = apply_edits(context.source, edits)
    try:
        revised = build_context(new_source, context.requirement)
        if not revised.compiler_valid:
            return "contract_edit_compiler_rejected"
        matched, _ = resolve_targets(revised, enhanced=True, generalized=True)
        if len(matched) != len(targets) or not all(target.matches for target in matched):
            return "contract_edit_unresolved"
        predictions = project_values(revised, spec, deadline, supplied, strict=True)
    except UnsupportedProjection:
        return "unsupported_domain"
    except (ContextLimit, RecursionError):
        record_limit("projection_limit", "source_context")
        return "analysis_limited"
    except ProjectionLimit:
        return "analysis_limited"
    if not agrees(predictions, spec.examples):
        return "contract_conflicts_with_examples"
    if check_domain:
        domain_status = check_domain(revised, spec, report, deadline)
        if domain_status:
            return domain_status
    digest = source_revision(new_source)
    report["candidates"].append({
        "id": candidate_identity(report["revision"], digest), "source": new_source, "revision": digest,
        "cost": sum(edit_cost(context, edit) for edit in edits), "supplied": len(spec.examples),
        "validation": "compiler_valid_and_static_contract_and_examples" if spec.examples
        else "compiler_valid_and_static_contract_structure",
        "edits": [{"span": context_map.span(edit.span).model_dump(), "replacement": edit.replacement,
                   "action": f"{target.field}_contract", "function": spec.function,
                   "evidence": [f"ast:{target.record.node_id}"],
                   "requirement_origin": "interpreted_description" if target.derived_from_description
                   else "explicit_expression"} for target, edit in zip(mismatch, edits, strict=True)],
    })
    return "compatible_contract"


def agrees(values, examples):
    return all(type(got) is type(row.expected_return) and got == row.expected_return
               for got, row in zip(values, examples, strict=True))


def experiment_contractual(source, entry, requirement=None, bounds=None, partial=(), *, pairs=True,
                           profile=PROFILE, sites=None, model_for=select_models, values_for=checked_values,
                           check_domain=None):
    report = report_for(source, profile)
    deadline = monotonic() + SECONDS
    try:
        context = build_context(source, requirement)
        if not context.compiler_valid:
            return report | {"status": "compiler_invalid"}
        if entry is None and len(context.parsed.ast.functions) == 1:
            entry = context.parsed.ast.functions[0].name
        examples = requirement.examples if requirement else ()
        spec = specification(context, entry, examples, bounds, partial)
        if spec.return_type not in {"int", "bool"} or len(spec.parameters) > 3 or spec.status == "UNSUPPORTED_SIGNATURE":
            return report | {"status": "unsupported_signature", "clarification": "Select a supported scalar entry function."}
        identity = [spec.summary()["input_domain"], spec.partial]
        valid, inputs = inputs_for(spec)
        has_contract = requirement and (requirement.condition or requirement.return_expression or requirement.description)
        if not has_contract:
            report = search(source, entry, examples, profile=profile, augment=sites or extra_sites, pairs=pairs,
                            valid_input=valid, pinned_inputs=inputs, specification_id=identity, prepared=context,
                            model_for=model_for, values_for=values_for)
        else:
            report["entry"] = entry
            report["analysis"] = analysis_identity(report["revision"], profile, [
                entry, identity, requirement.description, requirement.condition, requirement.condition_ordinal,
                requirement.return_expression, requirement.return_ordinal,
                [(row.args, row.expected_return) for row in spec.examples],
            ])
            report["vectors"] = [{"arguments": row.args, "expected": row.expected_return} for row in spec.examples]
            def project_values(current, spec, cutoff, vectors, *, strict):
                _, model = model_for(current, spec.function, cutoff)
                return values_for(model, spec.function, vectors, strict=strict)

            report["status"] = check_contract(context, spec, report, deadline,
                                              project_values=project_values, check_domain=check_domain)
        observe_partial(context, spec, report, deadline)
        report["specification"] = spec.summary()
        return report
    except (InvalidRequirement, InvalidSpecification):
        return report | {"status": "invalid_contract"}
    except (ContextLimit, RecursionError):
        record_limit("projection_limit", "source_context")
        return report | {"status": "analysis_limited"}
    except ProjectionLimit:
        return report | {"status": "analysis_limited"}
