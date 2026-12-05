"""Conservative global constants established on successful function exits."""
from collections import deque
from time import monotonic

from ai.specification import INT_MAX, INT_MIN
from compiler import ast_nodes as ast

from .dataflow import effects
from .semantic_state import binding, scalar

MAX_ROUNDS = 3
MAX_TRANSFERS = 1_800


def literal_assignment(node, bindings):
    if not isinstance(node, ast.Assignment) or node.operator != "=" or not isinstance(node.target, ast.Identifier):
        return None
    key = binding(bindings, node.target)
    if key not in bindings.globals:
        return None
    value = scalar(node.value)
    kind = bindings.symbols[key].type.display()
    if (kind == "bool" and type(value) is bool) or (kind == "int" and type(value) is int and INT_MIN <= value <= INT_MAX):
        return key, value
    return None


def block_transfer(node, bindings, call_summaries, resolved):
    if isinstance(node, ast.ExpressionStatement):
        node = node.expression
    if isinstance(node, ast.FunctionCall) and isinstance(node.callee, ast.Identifier):
        target = node.callee.name
        summary = call_summaries.get(target)
        possible = summary["possible_global_writes"] if summary and not summary["effects_unknown"] else bindings.globals
        writes = set(possible)
        for argument in node.arguments:
            writes.update(effects(argument, bindings).writes)
        return writes, resolved.get(target, {})
    assignment = literal_assignment(node, bindings)
    values = {}
    if assignment:
        key, value = assignment
        values[key] = value
    return effects(node, bindings).writes, values


def exit_constants(graph, bindings, call_summaries, resolved, deadline):
    outgoing = graph.outgoing()
    incoming = {graph.entry: {}}
    pending = deque([graph.entry])
    queued = {graph.entry}
    transfers = {}
    count = 0
    while pending:
        if count >= MAX_TRANSFERS or monotonic() >= deadline:
            return {}
        count += 1
        source = pending.popleft()
        queued.remove(source)
        if source == graph.exit:
            continue
        if source not in transfers:
            transfers[source] = block_transfer(graph.blocks[source].expression, bindings, call_summaries, resolved)
        writes, established = transfers[source]
        result = {key: value for key, value in incoming[source].items() if key not in writes}
        result.update(established)
        for edge in outgoing[source]:
            target = edge.target
            previous = incoming.get(target)
            # First arrival establishes a state. Subsequent paths can only remove facts.
            joined = result
            if previous is not None:
                joined = {key: value for key, value in previous.items() if key in result and value == result[key]}
            if previous != joined:
                incoming[target] = joined
                if target not in queued:
                    pending.append(target)
                    queued.add(target)
    return incoming.get(graph.exit, {})


def postconditions(program, call_summaries):
    """Intersect definite constants across reachable successful exits and calls."""
    bindings = program.bindings
    if bindings is None or not bindings.globals:
        return {}
    resolved = {}
    for _ in range(MAX_ROUNDS):
        discovered = {}
        for item in program.functions:
            if monotonic() >= program.deadline:
                return resolved
            if not item.flow.complete:
                continue
            established = exit_constants(item.flow.graph, bindings, call_summaries, resolved, program.deadline)
            if established:
                discovered[item.function.name] = established
        if discovered == resolved:
            break
        resolved = discovered
    return resolved
