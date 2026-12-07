"""Development repair for affine return expressions over checked parameter bindings."""
from dataclasses import dataclass
from fractions import Fraction
from itertools import combinations

from analysis_evidence.identity import binding_identity, block_identity
from analysis_evidence.semantic_state import binding, scalar
from compiler import ast_nodes as ast

from .intention_candidates import Edit
from .intention_phase15_semantic import Site, search
from .specification import INT_MAX, INT_MIN

OPERATOR = "affine_return_literal"
MAX_LITERALS = 6
MAX_TERMS = 12


@dataclass(frozen=True, slots=True)
class Term:
    parameter: str | None
    literal: ast.ASTNode | None
    value: int
    sign: int

    def basis(self, inputs):
        return self.sign * (inputs[self.parameter] if self.parameter is not None else 1)


def terms(node, index, parameters, sign=1):
    key = binding(index, node)
    if key in parameters:
        return [Term(key, None, 1, sign)]
    value = scalar(node)
    if type(value) is int and INT_MIN <= value <= INT_MAX:
        return [Term(None, node, value, sign)]
    if not isinstance(node, ast.BinaryExpression):
        return []
    if node.operator in {"+", "-"}:
        left = terms(node.left, index, parameters, sign)
        right = terms(node.right, index, parameters, sign if node.operator == "+" else -sign)
        if left and right and len(left) + len(right) <= MAX_TERMS:
            return left + right
    if node.operator == "*":
        for variable, literal in ((node.left, node.right), (node.right, node.left)):
            key, value = binding(index, variable), scalar(literal)
            if key in parameters and type(value) is int and INT_MIN <= value <= INT_MAX:
                return [Term(key, literal, value, sign)]
    return []


def solve(rows):
    """Find the unique integral literal deltas supported by every supplied row."""
    first = next(((weights, target) for weights, target in rows if any(weights)), None)
    if first is None:
        return None
    weights, target = first
    if len(weights) == 1:
        solution = (Fraction(target, weights[0]),)
    else:
        a, b = weights
        second = next(((c, d, output) for (c, d), output in rows if a * d != b * c), None)
        if second is None:
            return None
        c, d, output = second
        determinant = a * d - b * c
        solution = (Fraction(target * d - b * output, determinant),
                    Fraction(a * output - target * c, determinant))
    if any(value.denominator != 1 or value == 0 for value in solution):
        return None
    deltas = tuple(map(int, solution))
    if all(sum(weight * delta for weight, delta in zip(weights, deltas, strict=True)) == target
           for weights, target in rows):
        return deltas
    return None


def return_site(item, index):
    statements = item.function.body.statements
    if not statements or not isinstance(statements[-1], ast.ReturnStatement):
        return None
    statement = statements[-1]
    if len(statements) == 1:
        expression = statement.value
    elif len(statements) == 2 and isinstance(statements[0], ast.VariableDeclaration):
        declaration = statements[0]
        key = index.declaration(declaration)
        graph = item.flow.graph
        site = next(block.id for block in graph.blocks if block.syntax is statement)
        origins = item.flow.for_binding(site, key)
        if (key is None or binding(index, statement.value) != key or len(origins) != 1
                or graph.blocks[origins[0].site].syntax is not declaration):
            return None
        statement, expression = declaration, declaration.initializer
    else:
        return None
    block = next(row for row in item.flow.graph.blocks if row.syntax is statement)
    return block, expression


def affine_sites(context, program, entry, examples):
    item = next((row for row in program.functions if row.function.name == entry), None)
    if item is None or not item.flow.complete or not examples:
        return []
    fn, index = item.function, program.bindings
    if fn.return_type != "int" or not 1 <= len(fn.parameters) <= 2 or any(p.type_name != "int" for p in fn.parameters):
        return []
    selected = return_site(item, index)
    if selected is None:
        return []
    block, expression = selected
    ordered_parameters = [index.declaration(param) for param in fn.parameters]
    values = terms(expression, index, set(ordered_parameters))
    editable = [term for term in values if term.literal is not None]
    labels = {row.args: row.expected_return for row in examples}
    if not 1 <= len(editable) <= MAX_LITERALS or not 3 <= len(labels) <= 16:
        return []
    sample_inputs = [(dict(zip(ordered_parameters, inputs, strict=True)), result) for inputs, result in labels.items()]
    residuals = [(inputs, result - sum(term.basis(inputs) * term.value for term in values))
                 for inputs, result in sample_inputs]
    ordinal = next(row.node_id for row in context.nodes if row.node is fn)
    evidence = block_identity(ordinal, block.id)
    referenced = tuple(binding_identity(key) for key in ordered_parameters
                       if any(term.parameter == key for term in values))
    columns = [(term, lambda inputs, term=term: term.basis(inputs), evidence) for term in editable]
    return repair_sites(columns, residuals, entry, referenced, OPERATOR)


def repair_sites(columns, residuals, entry, referenced, operator):
    """Emit a uniquely identified minimum-size edit bundle for the supplied rows."""
    for count in (1, 2):
        if len(residuals) < count + 2:
            break
        candidates = []
        for subset in combinations(columns, count):
            matrix = [(tuple(weight(inputs) for _, weight, _ in subset), target) for inputs, target in residuals]
            deltas = solve(matrix)
            if deltas is None:
                continue
            solved = tuple(term.value + delta for (term, _, _), delta in zip(subset, deltas, strict=True))
            if any(not INT_MIN <= value <= INT_MAX for value in solved):
                continue
            candidates.append(tuple(Site(operator, Edit(term.literal.span, f"({value})"), entry, evidence, referenced)
                                    for (term, _, evidence), value in zip(subset, solved, strict=True)))
            if len(candidates) > 1:
                return []
        if candidates:
            return list(candidates[0])
    return []


def experiment_affine_returns(source, entry, examples):
    result = search(source, entry, examples, allowed={OPERATOR},
                    augment=lambda context, program, _: affine_sites(context, program, entry, examples))
    return {**result, "configuration": "authored-affine-return-development"}
