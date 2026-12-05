"""Scoped contracts for bounded array scans recovered from checked Mini-C."""
from time import monotonic
from typing import Literal

from ai.intention_phase12 import loop_prefixes
from ai.specification import INT_MAX, INT_MIN
from compiler import ast_nodes as ast

from .identity import binding_identity, block_identity
from .intelligence_contract import Record
from .interprocedural import atom
from .semantic_state import binding, scalar


class ArrayRegion(Record):
    header: str
    binding: str
    length_binding: str
    first_index: int
    capacity: int
    bound_status: Literal["proven", "conditional"]
    guard_blocks: list[str]
    initializes_on_guard_exit: bool = False


class ArrayReadPrecondition(Record):
    block: str
    binding: str
    parameter: str
    offset: int
    interval: tuple[int, int]
    guard_status: Literal["covered", "unproved"]
    guard_blocks: list[str]


def parameter_bounds(state, binding_id):
    lower, upper = INT_MIN, INT_MAX
    low_guard, high_guard = None, None
    for key, operator, value, site, _ in sorted(state.paths):
        if key != binding_id:
            continue
        if operator in {">", ">=", "=="} and (candidate := value + (operator == ">")) > lower:
            lower, low_guard = candidate, site
        if operator in {"<", "<=", "=="} and (candidate := value - (operator == "<")) < upper:
            upper, high_guard = candidate, site
    return lower, upper, sorted({site for site in (low_guard, high_guard) if site is not None})


def read_preconditions(item, states, index, arrays, ordinal, deadline):
    """Necessary capacity bounds for direct returned reads from a fixed array."""
    flow = item.flow
    parameters = {index.declaration(node) for node in item.function.parameters if node.type_name == "int"}
    for block in flow.graph.blocks:
        if monotonic() >= deadline:
            return
        read = block.expression
        if block.kind != "return" or block.id not in states or not isinstance(read, ast.ArrayAccess):
            continue
        array = binding(index, read.array)
        address = atom(read.index, index)
        if array not in arrays or address is None or address[0] not in parameters:
            continue
        parameter, _, offset = address
        definitions = flow.for_binding(block.id, parameter)
        if not definitions or any(origin.site != flow.graph.entry for origin in definitions):
            continue
        required = max(INT_MIN, -offset), min(INT_MAX, arrays[array] - 1 - offset)
        lower, upper, guards = parameter_bounds(states[block.id], parameter)
        covered = required[0] <= lower <= upper <= required[1]
        yield ArrayReadPrecondition(block=block_identity(ordinal, block.id), binding=binding_identity(array),
                                   parameter=binding_identity(parameter), offset=offset, interval=required,
                                   guard_status="covered" if covered else "unproved",
                                   guard_blocks=[block_identity(ordinal, site) for site in guards] if covered else [])


def writes_every_iteration(loop, index, array, first_index):
    body = loop.body
    if isinstance(body, ast.Block):
        if len(body.statements) != 1:
            return False
        body, = body.statements
    if isinstance(body, ast.ExpressionStatement):
        body = body.expression
    if not isinstance(body, ast.Assignment) or body.operator != "=" or not isinstance(body.target, ast.ArrayAccess):
        return False
    return (binding(index, body.target.array) == array
            and binding(index, body.target.index) == index.declaration(loop.initializer)
            and first_index == 0)


def regions(item, states, index, arrays, ordinal, deadline):
    for block, array, length, _ in loop_prefixes(item, index, arrays):
        if monotonic() >= deadline:
            return
        if block.id not in states:
            continue
        lower, upper, guards = parameter_bounds(states[block.id], length)
        capacity = arrays[array]
        proven = 0 <= lower <= upper <= capacity
        first_index = scalar(block.syntax.initializer.initializer)
        yield ArrayRegion(header=block_identity(ordinal, block.id), binding=binding_identity(array),
                          length_binding=binding_identity(length), first_index=first_index,
                          capacity=capacity, bound_status="proven" if proven else "conditional",
                          guard_blocks=[block_identity(ordinal, site) for site in guards] if proven else [],
                          initializes_on_guard_exit=proven and writes_every_iteration(block.syntax, index, array, first_index))
