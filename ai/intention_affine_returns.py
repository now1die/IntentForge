"""Development repair for affine returns over scoped locals and one direct helper."""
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
MAX_LOCAL_DECLARATIONS = 8


@dataclass(frozen=True, slots=True)
class Term:
    parameter: str | None
    literal: ast.ASTNode | None
    value: int
    sign: int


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


@dataclass(frozen=True, slots=True)
class LinearValue:
    value: int
    weights: dict[int, int]

    def combine(self, other, sign):
        weights = self.weights.copy()
        for key, weight in other.weights.items():
            weights[key] = weights.get(key, 0) + sign * weight
        return LinearValue(self.value + sign * other.value, weights)

    def scale(self, factor):
        return LinearValue(self.value * factor, {key: factor * weight for key, weight in self.weights.items()})


class UnsupportedAffine(ValueError):
    """Outside the bounded straight-line repair model."""


class AffineTrace:
    def __init__(self, context, program):
        self.index = program.bindings
        self.functions = {item.function.name: item for item in program.functions}
        self.ordinals = {id(row.node): row.node_id for row in context.nodes}
        self.literals = {}
        self.bindings = set()
        self.called = False

    def expression(self, node, values, function, evidence):
        key = binding(self.index, node)
        if key in values:
            self.bindings.add(key)
            return values[key]
        literal = scalar(node)
        if type(literal) is int and INT_MIN <= literal <= INT_MAX:
            key = node.span.start.offset
            self.literals[key] = (Term(None, node, literal, 1), function, evidence)
            return LinearValue(literal, {key: 1})
        if isinstance(node, ast.BinaryExpression) and node.operator in {"+", "-", "*"}:
            left = self.expression(node.left, values, function, evidence)
            right = self.expression(node.right, values, function, evidence)
            if node.operator in {"+", "-"}:
                return left.combine(right, 1 if node.operator == "+" else -1)
            # Two editable factors would introduce a product of unknowns.
            if left.weights and right.weights:
                raise UnsupportedAffine
            if type(scalar(node.left)) is int:
                return left.scale(right.value)
            if type(scalar(node.right)) is int:
                return right.scale(left.value)
        if isinstance(node, ast.FunctionCall) and isinstance(node.callee, ast.Identifier) and not self.called:
            target = node.callee.name
            if target != function:
                self.called = True
                args = [self.expression(arg, values, function, evidence) for arg in node.arguments]
                return self.evaluate(target, args)
        raise UnsupportedAffine


    def evaluate(self, name, args):
        item = self.functions.get(name)
        if item is None or not item.flow.complete:
            raise UnsupportedAffine
        function = item.function
        statements = function.body.statements
        if (function.return_type != "int" or len(args) != len(function.parameters)
                or any(param.type_name != "int" for param in function.parameters)
                or not 1 <= len(statements) <= MAX_LOCAL_DECLARATIONS + 1
                or not isinstance(statements[-1], ast.ReturnStatement)):
            raise UnsupportedAffine
        ordinal = self.ordinals[id(function)]
        blocks = {id(row.syntax): row.id for row in item.flow.graph.blocks if row.id in item.reachable
                  and row.kind in {"statement", "return"}}
        values = {self.index.declaration(param): value for param, value in zip(function.parameters, args, strict=True)}
        for declaration in statements[:-1]:
            if not isinstance(declaration, ast.VariableDeclaration) or declaration.type_name != "int":
                raise UnsupportedAffine
            key = self.index.declaration(declaration)
            if key is None or id(declaration) not in blocks:
                raise UnsupportedAffine
            evidence = block_identity(ordinal, blocks[id(declaration)])
            values[key] = self.expression(declaration.initializer, values, name, evidence)
        result = statements[-1]
        if id(result) not in blocks:
            raise UnsupportedAffine
        return self.expression(result.value, values, name, block_identity(ordinal, blocks[id(result)]))


def affine_sites(context, program, entry, examples):
    labels = {row.args: row.expected_return for row in examples}
    if not 3 <= len(labels) <= 16 or program.bindings is None or any(type(value) is not int for value in labels.values()):
        return []
    trace = AffineTrace(context, program)
    residuals = []
    try:
        for args, expected in labels.items():
            if not 1 <= len(args) <= 2 or any(type(value) is not int for value in args):
                return []
            trace.called = False
            actual = trace.evaluate(entry, [LinearValue(value, {}) for value in args])
            residuals.append((actual.weights, expected - actual.value))
    except UnsupportedAffine:
        return []
    editable = set().union(*(weights for weights, _ in residuals))
    if not 1 <= len(editable) <= MAX_LITERALS:
        return []
    columns = []
    for key in sorted(editable):
        term, function, evidence = trace.literals[key]
        columns.append((term, lambda weights, key=key: weights.get(key, 0), function, evidence))
    referenced = tuple(map(binding_identity, sorted(trace.bindings)))
    return repair_sites(columns, residuals, referenced, OPERATOR)


def repair_sites(columns, residuals, referenced, operator):
    """Emit a uniquely identified minimum-size edit bundle for the supplied rows."""
    for count in (1, 2):
        if len(residuals) < count + 2:
            break
        candidates = []
        for subset in combinations(columns, count):
            matrix = [(tuple(weight(inputs) for _, weight, _, _ in subset), target) for inputs, target in residuals]
            deltas = solve(matrix)
            if deltas is None:
                continue
            solved = tuple(term.value + delta for (term, _, _, _), delta in zip(subset, deltas, strict=True))
            if any(not INT_MIN <= value <= INT_MAX for value in solved):
                continue
            candidates.append(tuple(Site(operator, Edit(term.literal.span, f"({value})"), function, evidence, referenced)
                                    for (term, _, function, evidence), value in zip(subset, solved, strict=True)))
            if len(candidates) > 1:
                return []
        if candidates:
            return list(candidates[0])
    return []


def experiment_affine_returns(source, entry, examples):
    result = search(source, entry, examples, allowed={OPERATOR},
                    augment=lambda context, program, _: affine_sites(context, program, entry, examples))
    return {**result, "configuration": "authored-affine-return-development"}
