"""Development synthesis for affine reductions in bounded monotone for loops."""
from analysis_evidence.identity import binding_identity, block_identity
from analysis_evidence.loop_invariants import signed_stride
from analysis_evidence.semantic_state import REVERSE, binding, scalar
from compiler import ast_nodes as ast

from .intention_affine_returns import Term, affine_sites, repair_sites, terms
from .intention_phase15_bounded import bounded_models, bounded_values
from .intention_phase15_semantic import search
from .specification import INT_MAX, INT_MIN

OPERATOR = "affine_accumulator_literal"
MAX_LATCHES = 64
MAX_BODY_LITERALS = 5


def accumulation_shape(function, index):
    if len(function.parameters) != 1 or function.parameters[0].type_name != "int" or function.return_type != "int":
        return None
    if len(function.body.statements) != 3:
        return None
    seed, loop, result = function.body.statements
    if not (isinstance(seed, ast.VariableDeclaration) and seed.type_name == "int"
            and isinstance(loop, ast.ForStatement) and isinstance(result, ast.ReturnStatement)):
        return None
    accumulator, parameter = index.declaration(seed), index.declaration(function.parameters[0])
    if not accumulator or not parameter or binding(index, result.value) != accumulator:
        return None
    initial, condition, body = loop.initializer, loop.condition, loop.body
    if not (isinstance(initial, ast.VariableDeclaration) and initial.type_name == "int"
            and isinstance(condition, ast.BinaryExpression) and condition.operator in {"<", "<=", ">", ">="}):
        return None
    counter = index.declaration(initial)
    if not counter:
        return None
    start, seed_value = scalar(initial.initializer), scalar(seed.initializer)
    if any(type(value) is not int or not INT_MIN <= value <= INT_MAX for value in (start, seed_value)):
        return None
    guard = binding(index, condition.left), binding(index, condition.right)
    if guard == (counter, parameter):
        operator = condition.operator
    elif guard == (parameter, counter):
        operator = REVERSE[condition.operator]
    else:
        return None
    direction = 1 if operator in {"<", "<="} else -1
    step = signed_stride(index, loop.update, counter)
    if not step or step * direction <= 0:
        return None
    if isinstance(body, ast.Block):
        if len(body.statements) != 1:
            return None
        body, = body.statements
    update = body.expression if isinstance(body, ast.ExpressionStatement) else None
    if not (isinstance(update, ast.Assignment) and update.operator in {"+=", "-="}
            and binding(index, update.target) == accumulator):
        return None
    body_terms = terms(update.value, index, {counter}, 1 if update.operator == "+=" else -1)
    if not body_terms or sum(term.literal is not None for term in body_terms) > MAX_BODY_LITERALS:
        return None
    return seed, seed_value, body, body_terms, start, step, operator, (accumulator, counter, parameter)


def iteration_shape(start, step, operator, limit):
    direction = 1 if step > 0 else -1
    distance = direction * (limit - start) + (operator in {"<=", ">="})
    count = (max(0, distance) + abs(step) - 1) // abs(step)
    if count > MAX_LATCHES or not INT_MIN <= start + count * step <= INT_MAX:
        return None
    return count, count * (2 * start + (count - 1) * step) // 2


def accumulator_sites(context, program, entry, examples):
    item = next((row for row in program.functions if row.function.name == entry), None)
    distinct = {row.args: row.expected_return for row in examples}
    if item is None or not item.flow.complete or not 3 <= len(distinct) <= 16:
        return []
    if not (shape := accumulation_shape(item.function, program.bindings)):
        if any(block.kind == "loop_header" for block in item.flow.graph.blocks):
            return affine_sites(context, program, entry, examples, loops=True, operator=OPERATOR)
        return []
    declaration, seed, body, body_terms, start, step, operator, bindings = shape
    ordinal = next(row.node_id for row in context.nodes if row.node is item.function)
    sites = {id(row.syntax): block_identity(ordinal, row.id) for row in item.flow.graph.blocks}
    columns = [(Term(None, declaration.initializer, seed, 1), lambda _: 1, entry, sites[id(declaration)])]
    residuals = []
    for (limit,), expected in distinct.items():
        moments = iteration_shape(start, step, operator, limit)
        if moments is None:
            return []
        count, total = moments
        original = seed + sum(term.sign * term.value * (total if term.parameter else count) for term in body_terms)
        residuals.append((moments, expected - original))
    for term in body_terms:
        if term.literal is not None:
            columns.append((term, lambda pair, term=term: term.sign * pair[int(term.parameter is not None)], entry, sites[id(body)]))
    referenced = tuple(map(binding_identity, bindings))
    return repair_sites(columns, residuals, referenced, OPERATOR)


def experiment_accumulator(source, entry, examples):
    result = search(source, entry, examples, allowed={OPERATOR},
                    augment=lambda context, program, _: accumulator_sites(context, program, entry, examples),
                    model_for=bounded_models, values_for=bounded_values)
    return {**result, "configuration": "authored-accumulator-development"}
