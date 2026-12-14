"""Deterministic comparison rules for the same validated development pool."""
from analysis_evidence.source_map import SourceMap
from compiler import ast_nodes as ast
from compiler.symbol_table import BOOL_TYPE, SymbolKind

from ai.intention_context import ast_children, build_context


def expressions(node):
    yield node
    for _, child in ast_children(node):
        yield from expressions(child)


def revised_ranges(edits):
    offset = 0
    for edit in sorted(edits, key=lambda row: row["span"]["start"]["byte_offset"]):
        start = edit["span"]["start"]["byte_offset"]
        end = edit["span"]["end"]["byte_offset"]
        size = len(edit["replacement"].encode())
        yield start + offset, start + offset + size
        offset += size - (end - start)


def changed_predicates(context, ranges):
    offsets = SourceMap(context.source, "main.mc").byte_offsets
    for row in context.nodes:
        node = row.node
        if isinstance(node, (ast.IfStatement, ast.WhileStatement, ast.ForStatement)):
            predicate = node.condition
        elif isinstance(node, ast.ReturnStatement):
            predicate = node.value
        else:
            continue
        if predicate is None or context.semantic.expression_types.get(id(predicate)) != BOOL_TYPE:
            continue
        left, right = offsets[predicate.span.start.offset], offsets[predicate.span.end.offset]
        if any(left <= start < right or start < left < end for start, end in ranges):
            yield predicate


def predicate_complexity(candidate):
    context = build_context(candidate["source"])
    ranges = tuple(revised_ranges(candidate["edits"]))
    bindings = {}
    operations = 0
    for predicate in changed_predicates(context, ranges):
        for node in expressions(predicate):
            if isinstance(node, (ast.BinaryExpression, ast.UnaryExpression, ast.FunctionCall, ast.ArrayAccess)):
                operations += 1
            if isinstance(node, ast.Identifier):
                symbol = context.visible_at(node.span.start.offset).get(node.name)
                if symbol is not None:
                    bindings[symbol.id] = symbol.kind
    return operations, len(bindings), sum(kind != SymbolKind.PARAMETER for kind in bindings.values())


def rank_orders(pool):
    """Score without access to expected or held-out outcomes."""
    emitted = list(range(len(pool)))
    costs = [candidate["cost"] for candidate in pool]
    complexity = [predicate_complexity(candidate) for candidate in pool]
    return {
        "emitted": emitted,
        "edit_cost": sorted(emitted, key=costs.__getitem__),
        "predicate_complexity": sorted(emitted, key=lambda index: (*complexity[index], costs[index])),
    }, complexity
