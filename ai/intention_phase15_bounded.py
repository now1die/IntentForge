"""Opt-in v4 synthesis for supported, bounded scalar recurrence contracts."""
from analysis_evidence.identity import binding_identity, block_identity
from analysis_evidence.semantic_state import binding, scalar
from compiler import ast_nodes as ast

from .intention_candidates import Edit
from .intention_phase15_contractual import experiment_contractual, extra_sites
from .intention_phase15_semantic import Site

PROFILE = "phase15-bounded-v4"
MAX_STRIDE = 16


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


def loop_stride_sites(context, program, entry, examples):
    """Use the shared countdown constraint for an otherwise empty for loop."""
    if len(examples) < 2:
        return []
    flow = next((item for item in program.functions if item.function.name == entry), None)
    if flow is None or flow.function.return_type != "int":
        return []
    function = flow.function
    statements = function.body.statements
    if (len(statements) != 2 or not isinstance(statements[0], ast.ForStatement)
            or not isinstance(statements[1], ast.ReturnStatement)):
        return []
    loop, returned = statements
    guard = loop.condition
    if (not isinstance(loop.body, ast.Block) or loop.body.statements
            or not isinstance(guard, ast.BinaryExpression) or guard.operator not in {">", ">="}):
        return []
    update = loop.update
    initial = loop.initializer
    if (not isinstance(update, ast.Assignment) or update.operator != "-="
            or not isinstance(initial, ast.Assignment) or initial.operator != "="):
        return []
    boundary = scalar(guard.right)
    original = scalar(update.value)
    bindings = program.bindings
    key = binding(bindings, guard.left)
    parameters = [bindings.declaration(parameter) for parameter in function.parameters]
    if (type(boundary) is not int or type(original) is not int or original <= 0 or key is None
            or key not in parameters
            or any(binding(bindings, operand) != key
                   for operand in (initial.target, initial.value, update.target, returned.value))):
        return []
    block = next((row for row in flow.flow.graph.blocks if row.syntax is loop and row.kind == "loop_header"), None)
    if block is None or block.id not in flow.reachable:
        return []
    ordinal = next(row.node_id for row in context.nodes if row.node is function)
    cut = boundary - (guard.operator == ">=")
    return [
        Site("loop_stride_constraint", Edit(update.value.span, str(stride)), entry,
             block_identity(ordinal, block.id), (binding_identity(key),))
        for stride in compatible_strides(cut, examples, parameters.index(key), original)
    ]


def experiment_bounded(source, entry, requirement=None, bounds=None, partial=()):
    examples = requirement.examples if requirement is not None else ()

    def sites(context, program, model):
        selected = entry
        if selected is None and len(program.functions) == 1:
            selected = program.functions[0].function.name
        return (
            stride_sites(context, program, model, selected, examples)
            + loop_stride_sites(context, program, selected, examples)
            + extra_sites(context, program, model)
        )

    return experiment_contractual(source, entry, requirement, bounds, partial, profile=PROFILE, sites=sites)
