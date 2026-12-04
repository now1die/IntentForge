"""Scoped contracts for bounded array scans recovered from checked Mini-C."""
from time import monotonic
from typing import Literal

from ai.intention_phase12 import loop_prefixes
from ai.specification import INT_MAX, INT_MIN

from .identity import binding_identity, block_identity
from .intelligence_contract import Record
from .semantic_state import scalar


class ArrayRegion(Record):
    header: str
    binding: str
    length_binding: str
    first_index: int
    capacity: int
    bound_status: Literal["proven", "conditional"]
    guard_blocks: list[str]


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
        yield ArrayRegion(header=block_identity(ordinal, block.id), binding=binding_identity(array),
                          length_binding=binding_identity(length), first_index=scalar(block.syntax.initializer.initializer),
                          capacity=capacity, bound_status="proven" if proven else "conditional",
                          guard_blocks=[block_identity(ordinal, site) for site in guards])
