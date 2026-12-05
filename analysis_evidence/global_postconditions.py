"""Conservative global constants established by successful straight-line calls."""
from time import monotonic

from ai.specification import INT_MAX, INT_MIN
from compiler import ast_nodes as ast

from .dataflow import effects
from .semantic_state import binding, scalar

MAX_ROUNDS = 3
STRAIGHT_LINE = (ast.ExpressionStatement, ast.VariableDeclaration, ast.ArrayDeclaration)


def literal_assignment(node, bindings):
    if not isinstance(node, ast.Assignment) or node.operator != "=" or not isinstance(node.target, ast.Identifier):
        return None
    key = binding(bindings, node.target)
    if key not in bindings.globals:
        return None
    value = scalar(node.value)
    kind = bindings.symbols[key].type.display()
    if (kind == "bool" and type(value) is bool) or (kind == "int" and type(value) is int and INT_MIN <= value <= INT_MAX):
        return key, value
    return None


def postconditions(program, call_summaries):
    """Carry definite constants through supported sequences and up to two calls."""
    bindings = program.bindings
    if bindings is None or not bindings.globals:
        return {}
    resolved = {}
    for _ in range(MAX_ROUNDS):
        discovered = {}
        for item in program.functions:
            if monotonic() >= program.deadline:
                return resolved
            name = item.function.name
            sequence = item.function.body.statements
            if not item.flow.complete or not sequence:
                continue
            last = sequence[-1]
            body = sequence[:-1] if isinstance(last, ast.ReturnStatement) else sequence
            if any(not isinstance(row, STRAIGHT_LINE) for row in body):
                continue
            established = {}
            for statement in sequence:
                if isinstance(statement, ast.ExpressionStatement):
                    node = statement.expression
                elif isinstance(statement, ast.ReturnStatement):
                    node = statement.value
                else:
                    node = statement
                if isinstance(node, ast.FunctionCall) and isinstance(node.callee, ast.Identifier):
                    target = node.callee.name
                    summary = call_summaries.get(target)
                    possible = (summary["possible_global_writes"] if summary and not summary["effects_unknown"]
                                else bindings.globals)
                    for key in possible:
                        established.pop(key, None)
                    for argument in node.arguments:
                        for key in effects(argument, bindings).writes:
                            established.pop(key, None)
                    established.update(resolved.get(target, {}))
                else:
                    for key in effects(node, bindings).writes:
                        established.pop(key, None)
                    if assignment := literal_assignment(node, bindings):
                        key, value = assignment
                        established[key] = value
            if established:
                discovered[name] = established
        if discovered == resolved:
            break
        resolved = discovered
    return resolved
