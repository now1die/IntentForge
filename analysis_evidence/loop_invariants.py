"""Inductive facts for a single monotone update over an initialized local integer."""
from typing import Literal

from ai.specification import INT_MAX, INT_MIN
from compiler import ast_nodes as ast

from .identity import binding_identity, block_identity
from .intelligence_contract import Record
from .semantic_state import binding, comparison, scalar, transfer


class LoopInvariant(Record):
    header: str
    binding: str
    step: int
    exit_relation: Literal[">=", "<="]
    exit_boundary: int
    ordinary_exit_interval: tuple[int, int]
    maximum_latches: int
    entry_interval: tuple[int, int] | None = None
    entry_latch_bound: int | None = None


def stride_update(item, loop, key):
    if isinstance(loop, ast.ForStatement):
        body = loop.body.span
        for site in item.flow.graph.blocks:
            span = site.syntax.span
            if body.start.offset <= span.start.offset and span.end.offset <= body.end.offset:
                if key in item.flow.effects[site.id].writes:
                    return None
        return loop.update
    body = loop.body
    if isinstance(body, ast.Block):
        if len(body.statements) != 1:
            return None
        body = body.statements[0]
    return body.expression if isinstance(body, ast.ExpressionStatement) else body


def signed_stride(index, update, key):
    if isinstance(update, ast.UpdateExpression) and binding(index, update.operand) == key:
        return {"++": 1, "--": -1}.get(update.operator)
    if not isinstance(update, ast.Assignment) or binding(index, update.target) != key:
        return None
    if update.operator in {"+=", "-="}:
        value, operator = scalar(update.value), update.operator[0]
    elif update.operator == "=" and isinstance(update.value, ast.BinaryExpression):
        left, right, operator = update.value.left, update.value.right, update.value.operator
        if operator in {"+", "-"} and binding(index, left) == key:
            value = scalar(right)
        elif operator == "+" and binding(index, right) == key:
            value = scalar(left)
        else:
            return None
    else:
        return None
    if type(value) is not int or not 0 < value <= INT_MAX:
        return None
    return value if operator == "+" else -value


def entry_interval(flow, header, key, states, index, arrays):
    """Take the hull of known counter values on all reachable non-back edges."""
    values = []
    for edge in flow.graph.edges:
        if edge.target != header or edge.kind == "back" or edge.source not in states:
            continue
        state = transfer(flow.graph.blocks[edge.source], states[edge.source], flow.effects[edge.source], index, arrays)
        value = next((value for slot, kind, value in state.constants if slot == (key, None) and kind == "int"), None)
        if value is None or not INT_MIN <= value <= INT_MAX:
            return None
        values.append(value)
    return (min(values), max(values)) if values else None


def invariants(item, states, index, arrays, function_ordinal):
    """Return intervals for exits after at least one latch, with no overflow on any latch."""
    for block in item.flow.graph.blocks:
        loop = block.syntax
        if (block.kind != "loop_header" or block.id not in states
                or not isinstance(loop, (ast.ForStatement, ast.WhileStatement))):
            continue
        predicate = comparison(index, loop.condition)
        if not predicate:
            continue
        key, operator, limit = predicate
        if (key in index.globals or index.symbols[key].type.display() != "int"
                or (key, None) not in states[block.id].must):
            continue
        step = signed_stride(index, stride_update(item, loop, key), key)
        if step is None:
            continue
        stride = abs(step)
        if operator in {"<", "<="} and step > 0:
            exit_boundary = limit + (operator == "<=")
            interval = exit_boundary, exit_boundary + stride - 1
            if not INT_MIN < exit_boundary or interval[1] > INT_MAX:
                continue
            distance = exit_boundary - INT_MIN
            relation = ">="
        elif operator in {">", ">="} and step < 0:
            exit_boundary = limit - (operator == ">=")
            interval = exit_boundary - stride + 1, exit_boundary
            if not exit_boundary < INT_MAX or interval[0] < INT_MIN:
                continue
            distance = INT_MAX - exit_boundary
            relation = "<="
        else:
            continue
        initial = entry_interval(item.flow, block.id, key, states, index, arrays)
        entry_bound = None
        if initial is not None:
            from_entry = exit_boundary - initial[0] if step > 0 else initial[1] - exit_boundary
            entry_bound = (max(0, from_entry) + stride - 1) // stride
        yield LoopInvariant(header=block_identity(function_ordinal, block.id), binding=binding_identity(key),
                            step=step, exit_relation=relation, exit_boundary=exit_boundary,
                            ordinary_exit_interval=interval, maximum_latches=(distance + stride - 1) // stride,
                            entry_interval=initial, entry_latch_bound=entry_bound)
