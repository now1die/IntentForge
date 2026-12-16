"""Opt-in v4 synthesis for supported, bounded scalar recurrence contracts."""
from dataclasses import replace
from itertools import product
from math import prod
from time import monotonic

from analysis_evidence.identity import binding_identity, block_identity, node_identity, source_revision
from analysis_evidence.semantic_state import binding, propagate, scalar
from compiler import ast_nodes as ast

from .intention_candidates import Edit
from .intention_context import Example
from .intention_phase12 import loop_prefixes
from .intention_phase15_contractual import experiment_contractual, extra_sites
from .intention_phase15_semantic import SemanticProgress, SemanticProjection, Site, select_models
from .limit_diagnostics import record_limit
from .intention_phase8 import ProjectionLimit, UnsupportedProjection
from .intention_phase95_flow import InvalidSample, Loop, project
from .specification import typed

PROFILE = "phase15-bounded-v4"
MAX_STRIDE = 16
MAX_CONTRACT_INPUTS = 32


def compatible_strides(boundary, examples, index, original):
    constrained = [(row.args[index], row.expected_return) for row in examples]
    if any(result != argument for argument, result in constrained if argument <= boundary):
        return []
    descending = [(argument, result) for argument, result in constrained if argument > boundary]
    if not descending or any(result > boundary for _, result in descending):
        return []
    return [
        stride for stride in range(1, MAX_STRIDE + 1)
        if stride != original
        and all((argument - result) % stride == 0 and result + stride > boundary for argument, result in descending)
    ]


def stride_sites(context, program, model, entry, examples):
    """Solve strides from the return values of direct scalar countdowns.

    For a base case that returns the countdown parameter at or below the
    boundary, n reaches r exactly when the distance is divisible by the
    stride and the preceding step was still above the boundary.
    """
    if len(examples) < 2 or entry not in model.countdowns:
        return []
    flow = next(item for item in program.functions if item.function.name == entry)
    function = flow.function
    if function.return_type != "int":
        return []
    index, tail_id = model.countdowns[entry]
    key = program.bindings.declaration(function.parameters[index])
    guard, tail = function.body.statements
    base = model.return_statement(guard.then_branch)
    if binding(program.bindings, base.value) != key:
        return []
    step = tail.value.arguments[index]
    if step.operator != "-":
        return []
    boundary = scalar(guard.condition.right) - (guard.condition.operator == "<")
    block = next((row for row in flow.flow.graph.blocks if id(row.expression) == tail_id), None)
    if block is None or block.id not in flow.reachable:
        return []
    ordinal = next(row.node_id for row in context.nodes if row.node is function)
    evidence = block_identity(ordinal, block.id)
    return [
        Site("recursive_stride_constraint", Edit(step.right.span, str(stride)), entry, evidence, (binding_identity(key),))
        for stride in compatible_strides(boundary, examples, index, scalar(step.right))
    ]


def loop_update(loop, bindings, key):
    if isinstance(loop, ast.ForStatement):
        initial = loop.initializer
        if (not isinstance(loop.body, ast.Block) or loop.body.statements
                or not isinstance(initial, ast.Assignment) or initial.operator != "="
                or binding(bindings, initial.target) != key or binding(bindings, initial.value) != key):
            return None
        return loop.update

    body = loop.body
    if isinstance(body, ast.Block):
        if len(body.statements) != 1:
            return None
        body = body.statements[0]
    if isinstance(body, ast.ExpressionStatement):
        return body.expression
    return body


class WhileStride(Loop):
    __slots__ = ()


def loop_stride_shape(loop, bindings):
    guard = loop.condition
    if not isinstance(guard, ast.BinaryExpression) or guard.operator not in {"<", "<=", ">", ">="}:
        return None
    key = binding(bindings, guard.left)
    boundary = scalar(guard.right)
    if key is None or type(boundary) is not int:
        return None
    direction = 1 if guard.operator in {"<", "<="} else -1
    update = loop_update(loop, bindings, key)
    if (not isinstance(update, ast.Assignment) or update.operator != ("+=" if direction > 0 else "-=")
            or binding(bindings, update.target) != key):
        return None
    original = scalar(update.value)
    if type(original) is not int or original <= 0:
        return None
    return key, boundary, direction, update, original


class BoundedProjection(SemanticProjection):
    def loop_site(self, item, block, initializations):
        loop = block.syntax
        if isinstance(loop, (ast.ForStatement, ast.WhileStatement)) and (shape := loop_stride_shape(loop, self.bindings)):
            key, _, direction, update, _ = shape
            if key in self.layout:
                guard = loop.condition
                summary = WhileStride if isinstance(loop, ast.WhileStatement) else Loop
                return summary(
                    self.layout[key].value, direction, False, guard.span, guard.operator,
                    self.context.text(guard.right.span), self.context.text(guard.left.span),
                    self.context.text(update.span), (),
                )
        return super().loop_site(item, block, initializations)


class BoundedProgress(SemanticProgress):
    def measure(self, summary, facts):
        if isinstance(summary, WhileStride):
            return facts[summary.slot]
        return super().measure(summary, facts)

    def progress(self, summary, facts, previous):
        if isinstance(summary, WhileStride):
            if (facts[summary.slot] - previous) * summary.direction <= 0:
                raise InvalidSample("NON_PROGRESSING_LATCH")
            return
        super().progress(summary, facts, previous)


def bounded_models(context, entry, deadline):
    return select_models(context, entry, deadline, projection=BoundedProjection)


def bounded_values(model, entry, vectors, *, strict):
    return [project(model, entry, args, observer=BoundedProgress(model, strict=strict)).value for args in vectors]


def loop_stride_sites(context, program, entry, examples):
    """Use the shared countdown constraint for loops with one unconditional update."""
    if len(examples) < 2:
        return []
    flow = next((item for item in program.functions if item.function.name == entry), None)
    if flow is None or flow.function.return_type != "int":
        return []
    function = flow.function
    statements = function.body.statements
    if (len(statements) != 2 or not isinstance(statements[0], (ast.ForStatement, ast.WhileStatement))
            or not isinstance(statements[1], ast.ReturnStatement)):
        return []
    loop, returned = statements
    bindings = program.bindings
    shape = loop_stride_shape(loop, bindings)
    if shape is None:
        return []
    key, boundary, direction, update, original = shape
    parameters = [bindings.declaration(parameter) for parameter in function.parameters]
    if key not in parameters or binding(bindings, returned.value) != key:
        return []
    block = next((row for row in flow.flow.graph.blocks if row.syntax is loop and row.kind == "loop_header"), None)
    if block is None or block.id not in flow.reachable:
        return []
    ordinal = next(row.node_id for row in context.nodes if row.node is function)
    # Normalize increasing progress to descent so the same exit and
    # congruence checks apply to either direction.
    position = parameters.index(key)
    cut = -direction * boundary - (loop.condition.operator in {"<=", ">="})
    normalized = tuple(Example((-direction * row.args[position],), -direction * row.expected_return)
                       for row in examples)
    return [
        Site("loop_stride_constraint", Edit(update.value.span, str(stride)), entry,
             block_identity(ordinal, block.id), (binding_identity(key),))
        for stride in compatible_strides(cut, normalized, 0, original)
    ]


def forwarded_stride_sites(context, program, model, entry, examples):
    """Project labelled outputs through one unconditional forwarding call."""
    if len(examples) < 2:
        return []
    caller = next((item.function for item in program.functions if item.function.name == entry), None)
    if caller is None or len(caller.body.statements) != 1:
        return []
    returned = caller.body.statements[0]
    if not isinstance(returned, ast.ReturnStatement) or not isinstance(returned.value, ast.FunctionCall):
        return []
    call = returned.value
    if not isinstance(call.callee, ast.Identifier) or call.callee.name == entry or call.callee.name not in model.models:
        return []
    bindings = program.bindings
    parameters = tuple(bindings.declaration(param) for param in caller.parameters)
    forwarded = tuple(binding(bindings, arg) for arg in call.arguments)
    if len(forwarded) != len(parameters) or set(forwarded) != set(parameters):
        return []
    positions = [parameters.index(key) for key in forwarded]
    mapped = tuple(Example(tuple(row.args[index] for index in positions), row.expected_return) for row in examples)
    helper = call.callee.name
    sites = stride_sites(context, program, model, helper, mapped) + loop_stride_sites(context, program, helper, mapped)
    origin = node_identity(next(row.node_id for row in context.nodes if row.node is call))
    return [replace(site, bindings=(*site.bindings, origin)) for site in sites]


def logical_tail_sites(context, program, entry, examples):
    """For a proven active-prefix read, try its greatest active index."""
    if len(examples) < 2:
        return []
    item = next((item for item in program.functions if item.function.name == entry), None)
    if item is None:
        return []
    index = program.bindings
    graph = item.flow.graph
    if not any(block.kind == "return" and isinstance(block.expression, ast.ArrayAccess) for block in graph.blocks):
        return []
    states, arrays = propagate(item, index, program.deadline)
    if states is None:
        raise ProjectionLimit(recorded=True)
    ordinal = next(row.node_id for row in context.nodes if row.node is item.function)
    sites = []
    for prefix, array, length, position in loop_prefixes(item, index, arrays):
        lengths = {row.args[position] for row in examples}
        if any(not 0 <= value <= arrays[array] for value in lengths) or sum(value > 0 for value in lengths) < 2:
            continue
        bypass = graph.reachable(excluding=prefix.id)
        for block in graph.blocks:
            read = block.expression
            if (block.kind != "return" or block.id not in states or block.id in bypass
                    or not isinstance(read, ast.ArrayAccess) or binding(index, read.array) != array
                    or binding(index, read.index) != length):
                continue
            if any(definition.site != item.flow.graph.entry for definition in item.flow.for_binding(block.id, length)):
                continue
            if not any(key == length and (operator == ">" and value >= 0 or operator in {">=", "=="} and value >= 1)
                       for key, operator, value, *_ in states[block.id].paths):
                continue
            sites.append(Site("logical_last_active_index", Edit(read.index.span, f"({index.symbols[length].name} - 1)"),
                              entry, block_identity(ordinal, block.id),
                              (binding_identity(array), binding_identity(length), block_identity(ordinal, prefix.id))))
    return sites


def check_finite_contract(context, spec, report, deadline):
    """Check defined, correctly typed returns on every explicitly admitted input."""
    if spec.bounds is None:
        return None
    axes = []
    for (_, kind), axis in zip(spec.parameters, spec.bounds, strict=True):
        if kind == "bool":
            axes.append((False, True))
        elif axis is None:
            report["contract_domain"] = {"status": "unbounded", "checked": 0}
            return None
        else:
            axes.append(range(axis.minimum, axis.maximum + 1))
    count = prod(map(len, axes))
    if count > MAX_CONTRACT_INPUTS:
        record_limit("projection_limit", "contract_domain_size")
        report["contract_domain"] = {"status": "too_large", "checked": 0, "size": count}
        return "contract_domain_limit"
    evidence = {"status": "checking", "checked": 0, "size": count, "source_revision": source_revision(context.source)}
    report["contract_domain"] = evidence
    try:
        _, model = bounded_models(context, spec.function, deadline)
        for arguments in product(*axes):
            if monotonic() >= deadline:
                raise ProjectionLimit("contract_domain", deadline=True)
            observation = project(model, spec.function, arguments, observer=BoundedProgress(model, strict=True))
            evidence["checked"] += 1
            if not typed(observation.value, spec.return_type):
                evidence.update(status="undefined_return", counterexample=arguments, issue=observation.issue)
                return "contract_domain_undefined"
    except (UnsupportedProjection, ProjectionLimit):
        evidence["status"] = "incomplete"
        return "contract_domain_incomplete"
    evidence["status"] = "checked_returns"
    return None


def experiment_bounded(source, entry, requirement=None, bounds=None, partial=()):
    examples = requirement.examples if requirement is not None else ()

    def sites(context, program, model):
        selected = entry
        if selected is None and len(program.functions) == 1:
            selected = program.functions[0].function.name
        return (
            stride_sites(context, program, model, selected, examples)
            + loop_stride_sites(context, program, selected, examples)
            + forwarded_stride_sites(context, program, model, selected, examples)
            + logical_tail_sites(context, program, selected, examples)
            + extra_sites(context, program, model)
        )

    return experiment_contractual(
        source, entry, requirement, bounds, partial, profile=PROFILE, sites=sites,
        model_for=bounded_models, values_for=bounded_values, check_domain=check_finite_contract,
    )
