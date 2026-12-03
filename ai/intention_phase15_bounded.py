"""Opt-in v4 synthesis for supported, bounded scalar recurrence contracts."""
from analysis_evidence.identity import binding_identity, block_identity
from analysis_evidence.semantic_state import binding, scalar

from .intention_candidates import Edit
from .intention_phase15_contractual import experiment_contractual, extra_sites
from .intention_phase15_semantic import Site

PROFILE = "phase15-bounded-v4"
MAX_STRIDE = 16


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
    constrained = [(row.args[index], row.expected_return) for row in examples]
    if any(result != argument for argument, result in constrained if argument <= boundary):
        return []
    descending = [(argument, result) for argument, result in constrained if argument > boundary]
    if not descending or any(result > boundary for _, result in descending):
        return []
    block = next((row for row in flow.flow.graph.blocks if id(row.expression) == tail_id), None)
    if block is None or block.id not in flow.reachable:
        return []
    ordinal = next(row.node_id for row in context.nodes if row.node is function)
    evidence = block_identity(ordinal, block.id)
    return [
        Site("recursive_stride_constraint", Edit(step.right.span, str(stride)), entry, evidence, (binding_identity(key),))
        for stride in range(1, MAX_STRIDE + 1)
        if stride != scalar(step.right)
        and all((argument - result) % stride == 0 and result + stride > boundary for argument, result in descending)
    ]


def experiment_bounded(source, entry, requirement=None, bounds=None, partial=()):
    examples = requirement.examples if requirement is not None else ()

    def sites(context, program, model):
        selected = entry
        if selected is None and len(program.functions) == 1:
            selected = program.functions[0].function.name
        return stride_sites(context, program, model, selected, examples) + extra_sites(context, program, model)

    return experiment_contractual(source, entry, requirement, bounds, partial, profile=PROFILE, sites=sites)
