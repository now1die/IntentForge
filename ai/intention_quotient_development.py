"""Bounded quotient repairs grounded in CFG witnesses and lexical definitions."""
from time import monotonic

from analysis_evidence.dataflow import effects
from analysis_evidence.identity import binding_identity, block_identity
from compiler import ast_nodes as ast

from .intention_candidates import Edit, point
from .intention_normalization_development import scalar_binding
from .intention_phase15_semantic import Site
from .intention_piecewise_development import observed_values, projected_expressions
from .intention_relational_development import return_expressions
from .specification import INT_MAX, INT_MIN

NORMALIZE_PAIR = "normalize_quotient_and_remainder"
BIAS = "adjust_quotient_bias"
ROUND = "round_quotient_by_remainder"
OPERATORS = {NORMALIZE_PAIR, BIAS, ROUND}
MAX_SITES = 8


def int_literal(node):
    return node.value if isinstance(node, ast.Literal) and type(node.value) is int else None


def stable_operand(item, index, left, right, first, second):
    """Match the binding and its reaching definitions at both evaluations."""
    literal = int_literal(left)
    if literal is not None and literal == int_literal(right):
        return ()
    key = scalar_binding(left, index)
    if key is None or key != scalar_binding(right, index):
        return None
    definitions = item.flow.for_binding(first, key)
    return (key,) if definitions and definitions == item.flow.for_binding(second, key) else None


def paired_declarations(context, item, index, reachable_returns, make_site):
    """Normalize adjacent integer quotient/remainder declarations before either value is used."""
    declarations = {id(block.syntax): block for block in item.flow.graph.blocks
                    if isinstance(block.syntax, ast.VariableDeclaration) and block.id in item.reachable}
    body = item.function.body.statements
    for first, second in zip(body, body[1:]):
        if id(first) not in declarations or id(second) not in declarations:
            continue
        left, right = first.initializer, second.initializer
        if (not isinstance(left, ast.BinaryExpression) or not isinstance(right, ast.BinaryExpression)
                or {left.operator, right.operator} != {"/", "%"}
                or first.type_name != "int" or second.type_name != "int"):
            continue
        first_site, second_site = declarations[id(first)], declarations[id(second)]
        dividend = stable_operand(item, index, left.left, right.left, first_site.id, second_site.id)
        divisor = stable_operand(item, index, left.right, right.right, first_site.id, second_site.id)
        if dividend is None or divisor is None:
            continue
        a, b = index.declaration(first), index.declaration(second)
        if a is None or b is None or not all(any(
                key in item.flow.effects[block_id].reads
                and any(definition.site == site.id for definition in item.flow.for_binding(block_id, key))
                for block_id in reachable_returns)
                for key, site in ((a, first_site), (b, second_site))):
            continue
        if int_literal(right.right) == 0:
            continue
        quotient, remainder = (first.name, second.name) if left.operator == "/" else (second.name, first.name)
        if divisor:
            divisor_text = context.text(right.right.span)
            condition = (f"({remainder} < 0 && {divisor_text} > 0) || "
                         f"({remainder} > 0 && {divisor_text} < 0)")
        else:
            divisor_text = context.text(right.right.span)
            condition = f"{remainder} < 0"
        # A nonzero opposite-sign remainder excludes the INT_MIN decrement and
        # guarantees that remainder + divisor fits the signed integer type.
        change = f" if ({condition}) {{ {quotient}--; {remainder} += {divisor_text}; }}"
        yield make_site(NORMALIZE_PAIR, second_site, point(second.span.end), change, (a, b, *dividend, *divisor))


def quotient_interval(values, rows, divisor):
    """Intersect numerator ranges for C-style truncating integer division."""
    low, high = INT_MIN, INT_MAX
    for value, (_, _, expected) in zip(values, rows, strict=True):
        first, last = expected * divisor, expected * divisor
        if expected <= 0:
            first -= divisor - 1
        if expected >= 0:
            last += divisor - 1
        low = max(low, first - value)
        high = min(high, last - value)
    return low, high


def rounded_return(context, block, node, expression, denominator, values, divisors, rows, make_site):
    """Use remainder tests instead of adding a bias that could overflow."""
    if any(type(value) is not int or value == 0 for value in divisors):
        return
    pairs = []
    for value, divisor in zip(values, divisors, strict=True):
        if value == INT_MIN and divisor == -1:
            return
        quotient, remainder = divmod(abs(value), abs(divisor))
        opposite = (value < 0) != (divisor < 0)
        pairs.append((-quotient if opposite else quotient, remainder, opposite))
    numerator = expression.text
    label = context.text(node.span)
    for down, adjustment in ((True, "-"), (False, "+")):
        predicted = [quotient + ((-1 if down else 1) if remainder and opposite == down else 0)
                     for quotient, remainder, opposite in pairs]
        if predicted != [expected for _, _, expected in rows]:
            continue
        rhs = context.text(node.right.span)
        if denominator is None:
            condition = f"({numerator}) % {rhs} {'<' if down else '>'} 0"
            keys = expression.bindings
        else:
            remainder = f"(({numerator}) % ({rhs}))"
            sign = "<" if down else ">"
            opposite_sign = ">" if down else "<"
            condition = (f"({rhs}) != 0 && (({remainder} {sign} 0 && ({rhs}) > 0)"
                         f" || ({remainder} {opposite_sign} 0 && ({rhs}) < 0))")
            keys = (*expression.bindings, *denominator.bindings)
        replacement = f"{{ if ({condition}) return ({label}) {adjustment} 1; return {label}; }}"
        yield make_site(ROUND, block, block.syntax.span, replacement, keys)


def reaching_quotient(item, index, block):
    value = block.expression
    if not isinstance(value, ast.Identifier):
        return value
    key = scalar_binding(value, index)
    reaching = item.flow.for_binding(block.id, key) if key is not None else ()
    if len(reaching) != 1:
        return None
    origin = item.flow.graph.blocks[reaching[0].site]
    if not isinstance(origin.syntax, ast.VariableDeclaration):
        return None
    initializer = origin.syntax.initializer
    if not isinstance(initializer, ast.BinaryExpression) or initializer.operator != "/":
        return None
    inputs = effects(initializer, index)
    if inputs.calls or inputs.array_access or inputs.writes:
        return None
    for operand in inputs.reads:
        definitions = item.flow.for_binding(origin.id, operand)
        if operand in index.globals or not definitions or definitions != item.flow.for_binding(block.id, operand):
            return None
    return initializer


def return_sites(context, program, model, item, states, block, rows, make_site):
    node = reaching_quotient(item, program.bindings, block)
    if (len(rows) < 2 or not any(got != want for _, got, want in rows)
            or not isinstance(node, ast.BinaryExpression) or node.operator != "/"):
        return
    divisor = int_literal(node.right)
    if divisor is not None and divisor <= 1:
        return
    base, offset = node.left, 0
    if isinstance(base, ast.BinaryExpression) and base.operator in {"+", "-"}:
        literal = int_literal(base.right)
        if literal is not None:
            offset = literal if base.operator == "+" else -literal
            base = base.left
    names, arithmetic, _ = return_expressions(context, program, model, item, block, states[block.id].must)
    if node is not block.expression:
        available = {expr.bindings[0]: expr.term for expr in names}
        if not effects(node, program.bindings).reads <= available.keys():
            return
        arithmetic, _ = projected_expressions(context, program, node, available)
    expression = next((expr for expr in (*names, *arithmetic) if expr.text == context.text(base.span)), None)
    if expression is None:
        return
    values = observed_values(expression, rows)
    if any(type(value) is not int for value in values):
        return
    if not offset:
        denominator = None
        if divisor is None:
            key = scalar_binding(node.right, program.bindings)
            denominator = next((name for name in names if name.bindings == (key,)), None)
            if denominator is None:
                return
        divisors = (divisor,) * len(rows) if denominator is None else observed_values(denominator, rows)
        yield from rounded_return(context, block, node, expression, denominator, values, divisors, rows, make_site)
        return
    if divisor is None:
        return
    low, high = quotient_interval(values, rows, divisor)
    # Moving a constant bias towards zero cannot introduce overflow where the
    # original numerator addition was defined.
    low, high = max(low, min(0, offset)), min(high, max(0, offset))
    for bias in dict.fromkeys((0, low, high)):
        if not low <= bias <= high or bias == offset:
            continue
        text = f"({expression.text})"
        if bias != 0:
            text += f" {'+' if bias > 0 else '-'} {abs(bias)}"
        if node is block.expression:
            yield make_site(BIAS, block, node.left.span, f"({text})", expression.bindings)
        else:
            yield make_site(BIAS, block, block.expression.span, f"({text}) / {divisor}", expression.bindings)


def quotient_sites(context, program, model, witnesses, facts):
    index = program.bindings
    ordinals = {id(row.node): row.node_id for row in context.nodes}
    sites = []
    for name, witnessed in witnesses.items():
        if monotonic() >= program.deadline:
            break
        item = model.functions[name]
        if item.function.return_type != "int" or not item.flow.complete:
            continue
        affected = {block_id for block_id, rows in witnessed.items() if any(got != want for _, got, want in rows)}
        if not affected:
            continue
        ordinal = ordinals[id(item.function)]

        def make_site(operator, block, span, text, keys):
            return Site(operator, Edit(span, text), name, block_identity(ordinal, block.id),
                        tuple(binding_identity(key) for key in dict.fromkeys(keys)))

        sites.extend(paired_declarations(context, item, index, affected, make_site))
        states, _ = facts(item, index, program.deadline)
        if states is None:
            break
        for block_id in sorted(affected):
            if len(sites) >= MAX_SITES or monotonic() >= program.deadline:
                return sites[:MAX_SITES]
            if block_id in states:
                block = item.flow.graph.blocks[block_id]
                sites.extend(return_sites(context, program, model, item, states, block, witnessed[block_id], make_site))
    return sites[:MAX_SITES]
