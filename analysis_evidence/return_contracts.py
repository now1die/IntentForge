"""Conservative integer intervals for successful returns and direct forwarding calls."""
from time import monotonic

from ai.specification import INT_MAX, INT_MIN
from compiler import ast_nodes as ast

from .identity import block_identity
from .intelligence_contract import Record
from .semantic_state import binding, scalar

MAX_ROUNDS = 3


class ReturnContract(Record):
    interval: tuple[int, int]
    return_blocks: list[str]
    direct_callees: list[str]


def local_interval(value, state, index):
    literal = scalar(value)
    if type(literal) is int and INT_MIN <= literal <= INT_MAX:
        return literal, literal
    key = binding(index, value)
    slot = key, None
    if key is None or key in index.globals or slot not in state.must or index.symbols[key].type.display() != "int":
        return None
    for place, kind, value in state.constants:
        if place == slot and kind == "int" and INT_MIN <= value <= INT_MAX:
            return value, value
    lower, upper = INT_MIN, INT_MAX
    for name, op, value, _, _ in state.paths:
        if name != key:
            continue
        if op in {">", ">=", "=="}:
            lower = max(lower, value + (op == ">"))
        if op in {"<", "<=", "=="}:
            upper = min(upper, value - (op == "<"))
    return (lower, upper) if lower <= upper else None


def return_contracts(program, state_by_function, ordinals):
    """Combine source-scoped facts over every reachable return in a bounded call graph."""
    resolved = {}
    for _ in range(MAX_ROUNDS):
        discovered = {}
        for item in program.functions:
            if monotonic() >= program.deadline:
                return resolved
            function, graph = item.function, item.flow.graph
            name = function.name
            states = state_by_function.get(name)
            if name in resolved or function.return_type != "int" or not item.flow.complete or not states:
                continue
            if any(edge.target == graph.exit and edge.source in states and edge.kind != "return" for edge in graph.edges):
                continue
            bounds, returns, callees = [], [], set()
            for block in graph.blocks:
                if block.kind != "return" or block.id not in states:
                    continue
                value = block.expression
                if isinstance(value, ast.FunctionCall) and isinstance(value.callee, ast.Identifier):
                    target = value.callee.name
                    contract = resolved.get(target)
                    if contract is None:
                        break
                    interval = contract.interval
                    callees.add(target)
                else:
                    interval = local_interval(value, states[block.id], program.bindings)
                    if interval is None:
                        break
                bounds.append(interval)
                returns.append(block_identity(ordinals[id(function)], block.id))
            else:
                if bounds:
                    interval = min(low for low, _ in bounds), max(high for _, high in bounds)
                    if interval != (INT_MIN, INT_MAX):
                        discovered[name] = ReturnContract(interval=interval, return_blocks=returns,
                                                          direct_callees=sorted(callees))
        if not discovered:
            break
        resolved.update(discovered)
    return resolved
