"""Inductive facts for a single monotone update over an initialized local integer."""
from typing import Literal

from ai.specification import INT_MAX, INT_MIN
from compiler import ast_nodes as ast

from .identity import binding_identity, block_identity
from .intelligence_contract import Record
from .semantic_state import binding, comparison, scalar


class LoopInvariant(Record):
    header: str
    binding: str
    step: int
    exit_relation: Literal[">=", "<="]
    exit_boundary: int
    ordinary_exit_interval: tuple[int, int]
    maximum_latches: int


def stride_update(loop):
    if isinstance(loop, ast.ForStatement):
        if isinstance(loop.body, ast.Block) and not loop.body.statements:
            return loop.update
        return None
    body = loop.body
    if isinstance(body, ast.Block):
        if len(body.statements) != 1:
            return None
        body = body.statements[0]
    return body.expression if isinstance(body, ast.ExpressionStatement) else body


def invariants(item, states, index, function_ordinal):
    """Return intervals for exits after at least one latch, with no overflow on any latch."""
    for block in item.flow.graph.blocks:
        loop = block.syntax
        if (block.kind != "loop_header" or block.id not in states
                or not isinstance(loop, (ast.ForStatement, ast.WhileStatement))):
            continue
        predicate = comparison(index, loop.condition)
        update = stride_update(loop)
        if not predicate or not isinstance(update, ast.Assignment) or update.operator not in {"+=", "-="}:
            continue
        key, operator, limit = predicate
        if (key in index.globals or binding(index, update.target) != key
                or index.symbols[key].type.display() != "int" or (key, None) not in states[block.id].must):
            continue
        stride = scalar(update.value)
        if type(stride) is not int or not 0 < stride <= INT_MAX:
            continue
        if operator in {"<", "<="} and update.operator == "+=":
            exit_boundary = limit + (operator == "<=")
            interval = exit_boundary, exit_boundary + stride - 1
            if not INT_MIN < exit_boundary or interval[1] > INT_MAX:
                continue
            distance = exit_boundary - INT_MIN
            relation, step = ">=", stride
        elif operator in {">", ">="} and update.operator == "-=":
            exit_boundary = limit - (operator == ">=")
            interval = exit_boundary - stride + 1, exit_boundary
            if not exit_boundary < INT_MAX or interval[0] < INT_MIN:
                continue
            distance = INT_MAX - exit_boundary
            relation, step = "<=", -stride
        else:
            continue
        yield LoopInvariant(header=block_identity(function_ordinal, block.id), binding=binding_identity(key),
                            step=step, exit_relation=relation, exit_boundary=exit_boundary,
                            ordinary_exit_interval=interval, maximum_latches=(distance + stride - 1) // stride)
