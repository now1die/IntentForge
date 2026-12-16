"""Development repair for affine returns over bounded control flow and direct calls."""
from dataclasses import dataclass
from itertools import combinations, product
from math import prod
from operator import eq, ge, gt, le, lt, ne
from time import monotonic

from analysis_evidence.identity import binding_identity, block_identity
from analysis_evidence.loop_invariants import signed_stride
from analysis_evidence.semantic_state import binding, scalar
from compiler import ast_nodes as ast

from .intention_candidates import Edit
from .intention_context import ContextLimit, Example, build_context
from .intention_phase15_semantic import Site, checked_values, search, select_models
from .intention_phase8 import ProjectionLimit, UnsupportedProjection
from .intention_requirements import InvalidRequirement, parse_expression
from .specification import Bounds, INT_MAX, INT_MIN, InvalidSpecification, specification, typed

OPERATOR = "affine_return_literal"
MAX_LITERALS = 6
MAX_TERMS = 12
MAX_TRACE_STEPS = 512
MAX_DIRECT_CALLS = 4
MAX_LOOP_VISITS = 65
COMPARISONS = {"<": lt, "<=": le, ">": gt, ">=": ge, "==": eq, "!=": ne}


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
        numerators, divisor = (target,), weights[0]
    else:
        a, b = weights
        second = next(((c, d, output) for (c, d), output in rows if a * d != b * c), None)
        if second is None:
            return None
        c, d, output = second
        numerators, divisor = (target * d - b * output, a * output - target * c), a * d - b * c
    divisions = tuple(divmod(value, divisor) for value in numerators)
    if any(remainder or not quotient for quotient, remainder in divisions):
        return None
    deltas = tuple(quotient for quotient, _ in divisions)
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
    """Outside the bounded relational repair model."""


class AffineTrace:
    def __init__(self, context, program, *, loops=False):
        self.index = program.bindings
        self.functions = {item.function.name: item for item in program.functions}
        self.ordinals = {id(row.node): row.node_id for row in context.nodes}
        self.graphs = {}
        self.literals = {}
        self.bindings = set()
        self.fixed_literals = set()
        self.loops = loops

    def begin(self):
        self.active = []
        self.calls = 0
        self.steps = 0

    def binding_value(self, node, values):
        key = binding(self.index, node)
        if key not in values:
            raise UnsupportedAffine
        self.bindings.add(key)
        return values[key]

    def expression(self, node, values, function, evidence, *, editable=True):
        if isinstance(node, ast.Identifier):
            return self.binding_value(node, values)
        literal = scalar(node)
        if type(literal) is int and INT_MIN <= literal <= INT_MAX:
            if not editable:
                return LinearValue(literal, {})
            key = node.span.start.offset
            if key not in self.literals:
                self.literals[key] = (Term(None, node, literal, 1), function, evidence)
            return LinearValue(literal, {key: 1})
        if isinstance(node, ast.UnaryExpression) and node.operator == "-":
            return self.expression(node.operand, values, function, evidence, editable=editable).scale(-1)
        if isinstance(node, ast.BinaryExpression) and node.operator in {"+", "-", "*"}:
            left = self.expression(node.left, values, function, evidence, editable=editable)
            right = self.expression(node.right, values, function, evidence, editable=editable)
            if node.operator in {"+", "-"}:
                return left.combine(right, 1 if node.operator == "+" else -1)
            if self.loops or type(scalar(node.left)) is int or type(scalar(node.right)) is int:
                if not right.weights:
                    return left.scale(right.value)
                if not left.weights:
                    return right.scale(left.value)
        if editable and isinstance(node, ast.FunctionCall) and isinstance(node.callee, ast.Identifier):
            target = node.callee.name
            if target not in self.active and self.calls < MAX_DIRECT_CALLS:
                self.calls += 1
                args = [self.expression(arg, values, function, evidence) for arg in node.arguments]
                return self.evaluate(target, args)
        raise UnsupportedAffine

    def branch(self, node, values, function, evidence):
        if isinstance(node, ast.Literal) and type(node.value) is bool:
            return node.value
        if not isinstance(node, ast.BinaryExpression) or node.operator not in COMPARISONS:
            raise UnsupportedAffine
        left = self.expression(node.left, values, function, evidence, editable=False)
        right = self.expression(node.right, values, function, evidence, editable=False)
        # An edit may never alter a path used to construct the equations.
        self.fixed_literals.update(left.weights)
        self.fixed_literals.update(right.weights)
        return COMPARISONS[node.operator](left.value, right.value)

    def prepare(self, item):
        graph = item.flow.graph
        fixed = set()
        headers = [block for block in graph.blocks if block.kind == "loop_header"]
        if headers:
            if not self.loops or len(headers) != 1 or not isinstance(headers[0].syntax, ast.ForStatement):
                raise UnsupportedAffine
            loop = headers[0].syntax
            initial = loop.initializer
            if not isinstance(initial, ast.VariableDeclaration):
                raise UnsupportedAffine
            counter = self.index.declaration(initial)
            if counter is None or not signed_stride(self.index, loop.update, counter):
                raise UnsupportedAffine
            fixed.update((id(initial), id(loop.update)))
        ordinal = self.ordinals[id(item.function)]
        evidence = tuple(block_identity(ordinal, row.id) for row in graph.blocks)
        return graph, graph.outgoing(), fixed, evidence

    def effect(self, node, values, name, evidence, editable):
        if isinstance(node, ast.VariableDeclaration) and node.type_name == "int":
            key = self.index.declaration(node)
            if key is None:
                raise UnsupportedAffine
            values[key] = self.expression(node.initializer, values, name, evidence, editable=editable)
            return
        if isinstance(node, ast.ExpressionStatement):
            node = node.expression
        if isinstance(node, ast.Assignment) and node.operator in {"=", "+=", "-="}:
            key = binding(self.index, node.target)
            if key in values:
                value = self.expression(node.value, values, name, evidence, editable=editable)
                if node.operator != "=":
                    value = values[key].combine(value, 1 if node.operator == "+=" else -1)
                values[key] = value
                self.bindings.add(key)
                return
        if isinstance(node, ast.UpdateExpression) and node.operator in {"++", "--"}:
            key = binding(self.index, node.operand)
            if key in values:
                previous = values[key]
                values[key] = LinearValue(previous.value + (1 if node.operator == "++" else -1), previous.weights)
                return
        raise UnsupportedAffine

    def evaluate(self, name, args):
        item = self.functions.get(name)
        if item is None or not item.flow.complete:
            raise UnsupportedAffine
        function = item.function
        if (function.return_type != "int" or len(args) != len(function.parameters)
                or any(param.type_name != "int" for param in function.parameters)):
            raise UnsupportedAffine
        if name not in self.graphs:
            self.graphs[name] = self.prepare(item)
        graph, outgoing, fixed, evidence = self.graphs[name]
        values = {self.index.declaration(param): value for param, value in zip(function.parameters, args, strict=True)}
        self.active.append(name)
        block_id, loop_visits = graph.entry, 0
        while self.steps < MAX_TRACE_STEPS:
            self.steps += 1
            block = graph.blocks[block_id]
            node = block.expression
            target = outgoing[block_id]
            if block.kind == "return":
                value = self.expression(node, values, name, evidence[block_id])
                self.active.pop()
                return value
            if block.kind in {"branch", "loop_header"}:
                if block.kind == "loop_header":
                    loop_visits += 1
                    if loop_visits > MAX_LOOP_VISITS:
                        break
                direction = "true" if self.branch(node, values, name, evidence[block_id]) else "false"
                target = [edge for edge in target if edge.kind == direction]
            elif block.kind in {"statement", "loop_latch"}:
                self.effect(node, values, name, evidence[block_id], id(block.syntax) not in fixed)
            elif block.kind != "entry":
                break
            if len(target) != 1:
                break
            block_id = target[0].target
        raise UnsupportedAffine


def affine_sites(context, program, entry, examples, *, loops=False, operator=OPERATOR):
    labels = {row.args: row.expected_return for row in examples}
    if not 3 <= len(labels) <= 16 or program.bindings is None or any(type(value) is not int for value in labels.values()):
        return []
    trace = AffineTrace(context, program, loops=loops)
    residuals = []
    try:
        for args, expected in labels.items():
            if not 1 <= len(args) <= 2 or any(type(value) is not int for value in args):
                return []
            trace.begin()
            actual = trace.evaluate(entry, [LinearValue(value, {}) for value in args])
            residuals.append((actual.weights, expected - actual.value))
    except UnsupportedAffine:
        return []
    editable = set().union(*(weights for weights, _ in residuals)) - trace.fixed_literals
    if not 1 <= len(editable) <= MAX_LITERALS:
        return []
    columns = []
    for key in sorted(editable):
        term, function, evidence = trace.literals[key]
        columns.append((term, lambda weights, key=key: weights.get(key, 0), function, evidence))
    referenced = tuple(map(binding_identity, sorted(trace.bindings)))
    return repair_sites(columns, residuals, referenced, operator)


def repair_sites(columns, residuals, referenced, operator):
    """Emit a uniquely identified minimum-size edit bundle for the supplied rows."""
    weights = [tuple(weight(inputs) for inputs, _ in residuals) for _, weight, _, _ in columns]
    targets = tuple(target for _, target in residuals)
    for count in (1, 2):
        if len(residuals) < count + 2:
            break
        candidates = []
        for indices in combinations(range(len(columns)), count):
            subset_weights = tuple(weights[index] for index in indices)
            matrix = list(zip(zip(*subset_weights, strict=True), targets, strict=True))
            deltas = solve(matrix)
            if deltas is None:
                continue
            subset = tuple(columns[index] for index in indices)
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


def contract_values(parameters, expression, kind, inputs, deadline):
    parse_expression(expression)
    signature = ", ".join(f"{data_type} {name}" for name, data_type in parameters)
    context = build_context(f"{kind} contract_probe({signature}) {{ return ({expression}); }}")
    if not context.compiler_valid:
        raise InvalidSpecification("The contract expression does not type-check.")
    _, model = select_models(context, "contract_probe", deadline)
    values = checked_values(model, "contract_probe", inputs, strict=True)
    if not all(typed(value, kind) for value in values):
        raise InvalidSpecification("The contract is undefined on its declared inputs.")
    return values


def experiment_affine_contract(source, entry, bounds, return_expression, *, precondition=None, examples=(), runner=None, max_parameters=2, max_inputs=16):
    """Solve against every admitted input of a small explicit integer contract."""
    configuration = "bounded-affine-contract-development"
    empty = {"decision": "ABSTAIN", "candidates": [], "configuration": configuration}
    if not bounds or not all(isinstance(axis, Bounds) for axis in bounds):
        return empty | {"status": "unsupported_contract_domain"}
    if len(bounds) > max_parameters or prod(axis.maximum - axis.minimum + 1 for axis in bounds) > max_inputs:
        return empty | {"status": "unsupported_contract_domain"}
    deadline = monotonic() + 0.7
    try:
        context = build_context(source)
        if not context.compiler_valid:
            return empty | {"status": "compiler_invalid"}
        spec = specification(context, entry, examples, bounds, ())
        if spec.return_type != "int" or any(kind != "int" for _, kind in spec.parameters):
            return empty | {"status": "unsupported_contract_domain"}
        inputs = tuple(product(*(range(axis.minimum, axis.maximum + 1) for axis in bounds)))
        if precondition is not None:
            accepted = contract_values(spec.parameters, precondition, "bool", inputs, deadline)
            inputs = tuple(row for row, keep in zip(inputs, accepted, strict=True) if keep)
        if len(inputs) < 3:
            return empty | {"status": "insufficient_contract_inputs"}
        expected = dict(zip(inputs, contract_values(spec.parameters, return_expression, "int", inputs, deadline),
                            strict=True))
        if any(expected.get(row.args) != row.expected_return for row in spec.examples):
            return empty | {"status": "contract_conflicts_with_examples"}
    except (InvalidSpecification, InvalidRequirement, UnsupportedProjection):
        return empty | {"status": "invalid_contract"}
    except (ContextLimit, ProjectionLimit, RecursionError):
        return empty | {"status": "analysis_limited"}
    labels = tuple(Example(args, result) for args, result in expected.items())
    constraints = dict(prepared=context, valid_input=expected.__contains__,
                       specification_id=[spec.summary()["input_domain"], precondition, return_expression])
    if runner is None:
        report = search(source, entry, labels, allowed={OPERATOR}, **constraints,
                        augment=lambda context, program, _: affine_sites(context, program, entry, labels))
    else:
        report = runner(source, entry, labels, **constraints)
    return report | {"configuration": configuration, "contract_inputs": len(inputs)}
