"""Development-only Boolean projection and reduction of pure scalar guards."""
from time import monotonic

from analysis_evidence.dataflow import effects
from analysis_evidence.identity import binding_identity, block_identity
from analysis_evidence.semantic_state import propagate
from compiler import ast_nodes as ast
from compiler.symbol_table import BOOL_TYPE

from .intention_candidates import Edit
from .intention_phase15_semantic import Site, select_models
from .intention_phase8 import COMPARISONS, MAX_DEPTH, MAX_NODES, ProjectionLimit, Term
from .intention_relational_development import ObservedProjection
from .specification import INT_MAX, INT_MIN

OPERATOR = "checked_guard_reduction"
MAX_GUARD_SITES = 12
LOGICAL = {"&&", "||"}
EQUALITY = {"==": "!=", "!=": "=="}


class BooleanProjection(ObservedProjection):
    def boolean(self, node, locals_, depth=0):
        types = self.context.semantic.expression_types
        if (isinstance(node, ast.BinaryExpression) and node.operator in EQUALITY
                and types.get(id(node.left)) == types.get(id(node.right)) == BOOL_TYPE):
            self.visits += 1
            if self.visits > MAX_NODES or depth > MAX_DEPTH or monotonic() >= self.deadline:
                raise ProjectionLimit
            operands = tuple(self.boolean(child, locals_, depth + 1) for child in (node.left, node.right))
            return Term(node.operator, operands, origin=id(node))
        return super().boolean(node, locals_, depth)


def boolean_models(context, entry, deadline):
    return select_models(context, entry, deadline, projection=BooleanProjection)


def predicate_key(node, bindings, initialized):
    """Canonical form for total scalar predicates over definitely assigned bindings."""
    if isinstance(node, ast.Identifier):
        symbol = bindings.identifiers.get(id(node))
        if symbol is not None and (symbol.id, None) in initialized:
            return ("binding", symbol.id)
    if isinstance(node, ast.Literal):
        if type(node.value) is bool:
            return ("literal", "bool", node.value)
        if type(node.value) is int and INT_MIN <= node.value <= INT_MAX:
            return ("literal", "int", node.value)
    if isinstance(node, ast.UnaryExpression) and node.operator == "!":
        operand = predicate_key(node.operand, bindings, initialized)
        if operand is not None:
            return operand[1] if operand[0] == "!" else ("!", operand)
    if isinstance(node, ast.BinaryExpression) and node.operator in COMPARISONS.keys() | LOGICAL:
        left = predicate_key(node.left, bindings, initialized)
        right = predicate_key(node.right, bindings, initialized)
        if left is None or right is None:
            return None
        if node.operator in {"==", "!=", *LOGICAL}:
            return (node.operator, *sorted((left, right)))
        if node.operator in {">", ">="}:
            return ("<" if node.operator == ">" else "<=", right, left)
        return (node.operator, left, right)
    return None


def predicate_edits(context, node, bindings, initialized):
    if isinstance(node, ast.UnaryExpression) and node.operator == "!":
        yield from predicate_edits(context, node.operand, bindings, initialized)
        return
    if not isinstance(node, ast.BinaryExpression):
        return
    types = context.semantic.expression_types
    left, right = node.left, node.right
    if types.get(id(left)) != BOOL_TYPE or types.get(id(right)) != BOOL_TYPE:
        return
    lhs = predicate_key(left, bindings, initialized)
    rhs = predicate_key(right, bindings, initialized)
    if node.operator in LOGICAL:
        # Both sides must be total so dropping a short-circuit test cannot
        # expose a fault or turn a fault into a value.
        yield node.span, lhs, f"({context.text(left.span)})"
        yield node.span, rhs, f"({context.text(right.span)})"
    elif node.operator in EQUALITY:
        operator = EQUALITY[node.operator]
        yield node.span, (operator, *sorted((lhs, rhs))), (
            f"(({context.text(left.span)}) {operator} ({context.text(right.span)}))"
        )
        for constant, operand, key in ((left, right, rhs), (right, left, lhs)):
            if isinstance(constant, ast.Literal) and type(constant.value) is bool:
                negate = constant.value != (node.operator == "==")
                text = f"({context.text(operand.span)})"
                yield node.span, ("!", key) if negate else key, f"!{text}" if negate else text
    for child in (left, right):
        yield from predicate_edits(context, child, bindings, initialized)


def guard_sites(context, program, model, *, facts=propagate):
    sites = []
    ordinals = {id(row.node): row.node_id for row in context.nodes}
    for item in program.functions:
        function = item.function.name
        if function not in model.models or not item.flow.complete:
            continue
        states, _ = facts(item, program.bindings, program.deadline)
        if states is None:
            raise ProjectionLimit
        for block in item.flow.graph.blocks:
            if block.kind not in {"branch", "loop_header", "return"} or block.id not in states:
                continue
            if monotonic() >= program.deadline:
                raise ProjectionLimit
            node = block.expression
            if context.semantic.expression_types.get(id(node)) != BOOL_TYPE:
                continue
            initialized = states[block.id].must
            if predicate_key(node, program.bindings, initialized) is None:
                continue
            cfg = block_identity(ordinals[id(item.function)], block.id)
            seen = set()
            bindings = tuple(binding_identity(key) for key in sorted(effects(node, program.bindings).reads))
            for span, key, replacement in predicate_edits(context, node, program.bindings, initialized):
                identity = (span.start.offset, span.end.offset, key)
                if identity in seen:
                    continue
                seen.add(identity)
                sites.append(Site(OPERATOR, Edit(span, replacement), function, cfg, bindings))
                if len(sites) == MAX_GUARD_SITES:
                    return sites
    return sites
