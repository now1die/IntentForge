"""Development-only guard synthesis from adjacent, explicitly labelled outcomes."""
from analysis_evidence.identity import binding_identity, block_identity
from analysis_evidence.semantic_state import binding, comparison, scalar
from compiler import ast_nodes as ast

from .intention_candidates import Edit
from .intention_phase15_semantic import Site, search
from .specification import INT_MAX, INT_MIN

OPERATOR = "adjacent_example_guard_boundary"


def return_value(statement):
    if isinstance(statement, ast.Block) and len(statement.statements) == 1:
        statement, = statement.statements
    return scalar(statement.value) if isinstance(statement, ast.ReturnStatement) else None


def guard_sites(context, program, entry, examples):
    """Propose a threshold only where adjacent examples identify its exact integer."""
    item = next((row for row in program.functions if row.function.name == entry), None)
    if item is None:
        return []
    fn, index = item.function, program.bindings
    if len(fn.parameters) != 1 or fn.parameters[0].type_name != "int" or fn.return_type != "bool":
        return []
    body = fn.body.statements
    if not body or not isinstance(body[-1], ast.ReturnStatement):
        return []
    accepted = return_value(body[-1])
    if type(accepted) is not bool or any(type(row.expected_return) is not bool for row in examples):
        return []
    rejected = not accepted
    parameter = index.declaration(fn.parameters[0])
    labels = {row.args[0]: row.expected_return for row in examples}
    positive = [value for value, result in labels.items() if result == accepted]
    if not positive:
        return []
    low, high = min(positive), max(positive)
    guards = []
    for statement in body[:-1]:
        if (not isinstance(statement, ast.IfStatement) or statement.else_branch is not None
                or return_value(statement.then_branch) is not rejected):
            return []
        fact = comparison(index, statement.condition)
        if not fact or fact[0] != parameter or fact[1] not in {"<", "<=", ">", ">="}:
            return []
        guards.append((statement, *fact[1:]))
    directions = {operator in {"<", "<="} for _, operator, _ in guards}
    if not guards or len(directions) != len(guards):
        return []
    ordinal = next(row.node_id for row in context.nodes if row.node is fn)
    graph = item.flow.graph
    blocks = {id(block.syntax): block.id for block in graph.blocks if block.kind == "branch"}
    sites = []
    for statement, operator, limit in guards:
        if operator in {"<", "<="}:
            adjacent, threshold = low - 1, low - (operator == "<=")
        else:
            adjacent, threshold = high + 1, high + (operator == ">=")
        if labels.get(adjacent) is not rejected or threshold == limit or not INT_MIN <= threshold <= INT_MAX:
            continue
        condition = statement.condition
        literal = condition.right if binding(index, condition.left) == parameter else condition.left
        sites.append(Site(OPERATOR, Edit(literal.span, str(threshold)), entry,
                          block_identity(ordinal, blocks[id(statement)]), (binding_identity(parameter),)))
    return sites


def experiment_guard_boundaries(source, entry, examples):
    """Run the development operator within existing compiler and projection limits."""
    result = search(source, entry, examples, allowed={OPERATOR},
                    augment=lambda context, program, _: guard_sites(context, program, entry, examples))
    return {**result, "configuration": "authored-guard-boundary-development"}
