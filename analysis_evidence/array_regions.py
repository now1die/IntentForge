"""Scoped contracts for bounded array scans recovered from checked Mini-C."""
from time import monotonic
from typing import Literal

from ai.intention_phase12 import loop_prefixes
from ai.specification import INT_MAX, INT_MIN
from compiler import ast_nodes as ast

from .identity import binding_identity, block_identity
from .intelligence_contract import Record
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
        lower, upper = INT_MIN, INT_MAX
        low_guard, high_guard = None, None
        for key, operator, value, site, _ in sorted(states[block.id].paths):
            if key != length:
                continue
            if operator in {">", ">=", "=="} and (candidate := value + (operator == ">")) > lower:
                lower, low_guard = candidate, site
            if operator in {"<", "<=", "=="} and (candidate := value - (operator == "<")) < upper:
                upper, high_guard = candidate, site
        capacity = arrays[array]
        proven = 0 <= lower <= upper <= capacity
        guards = sorted({site for site in (low_guard, high_guard) if site is not None}) if proven else []
        first_index = scalar(block.syntax.initializer.initializer)
        yield ArrayRegion(header=block_identity(ordinal, block.id), binding=binding_identity(array),
                          length_binding=binding_identity(length), first_index=first_index,
                          capacity=capacity, bound_status="proven" if proven else "conditional",
                          guard_blocks=[block_identity(ordinal, site) for site in guards],
                          initializes_on_guard_exit=proven and writes_every_iteration(block.syntax, index, array, first_index))
