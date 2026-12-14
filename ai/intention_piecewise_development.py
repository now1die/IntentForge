"""Evidence-driven alternatives for bounded, compiler-projected integer returns."""
from collections import defaultdict
from dataclasses import dataclass
from itertools import combinations
from time import monotonic

from analysis_evidence.dataflow import effects
from analysis_evidence.identity import binding_identity, block_identity
from compiler import ast_nodes as ast
from compiler.symbol_table import INT_TYPE

from .intention_candidates import Edit
from .intention_context import ast_children
from .intention_phase15_bounded import BoundedProgress
from .intention_phase15_semantic import Site
from .intention_phase8 import ProjectionLimit, Term, UnsupportedProjection, substitution
from .intention_phase85 import ScalarProjection
from .intention_phase95_flow import project
from .specification import INT_MAX, INT_MIN

PIECEWISE = "inferred_return_alternative"
ARITHMETIC = frozenset({"+", "-", "*", "/", "%"})
MAX_EXAMPLES = 32
MAX_EXPRESSIONS = 12
MAX_PREDICATES = 36
MAX_SITES = 8


def arithmetic_nodes(node):
    if isinstance(node, ast.BinaryExpression) and node.operator in ARITHMETIC:
        yield node
        for _, child in ast_children(node):
            yield from arithmetic_nodes(child)


@dataclass(frozen=True, slots=True)
class Expression:
    text: str
    term: Term
    bindings: tuple[str, ...]


def return_examples(program, model, entry, examples):
    """Use executed CFG paths to associate constraints with the existing return sites."""
    rows = defaultdict(list)
    for example in examples:
        sample = project(model, entry, example.args, trace=True, observer=BoundedProgress(model, strict=False))
        prefix = f"{entry}:return:"
        visited = [int(key[len(prefix):]) for key in sample.exits if key.startswith(prefix)]
        correct = type(sample.value) is int and sample.value == example.expected_return
        if len(visited) != 1:
            if not correct:
                return {}
            continue
        rows[visited[0]].append((example.args, sample.value, example.expected_return))
    return rows


def local_expressions(context, program, item, block):
    """Project only pure expressions whose parameter bindings still have their entry values."""
    graph = item.flow.graph
    visible = context.visible_at(block.expression.span.start.offset)
    parameters = {}
    names = []
    for index, parameter in enumerate(item.function.parameters):
        key = program.bindings.declaration(parameter)
        symbol = visible.get(parameter.name)
        definitions = item.flow.for_binding(block.id, key)
        if (symbol is not None and symbol.id == key and symbol.type == INT_TYPE
                and len(definitions) == 1 and definitions[0].site == graph.entry):
            parameters[key] = Term("parameter", value=index)
            names.append(Expression(symbol.name, parameters[key], (key,)))
    arithmetic, remainder = projected_expressions(context, program, block.expression, parameters)
    return names, arithmetic, remainder


def projected_expressions(context, program, expression, available):
    """Reuse checked scalar projection for pure, locally available subexpressions."""
    projector = ScalarProjection(context, program)
    arithmetic = []
    remainder = []
    for node in arithmetic_nodes(expression):
        if len(arithmetic) == MAX_EXPRESSIONS:
            break
        accessed = effects(node, program.bindings)
        if (accessed.calls or accessed.writes or accessed.array_access
                or not accessed.reads or not accessed.reads <= available.keys()):
            continue
        try:
            term = projector.expression(node, available, 0)
        except UnsupportedProjection:
            continue
        bindings = tuple(sorted(accessed.reads))
        arithmetic.append(Expression(context.text(node.span), term, bindings))
        if node.operator in {"/", "%"}:
            text = f"({context.text(node.left.span)}) % ({context.text(node.right.span)})"
            remainder.append(Expression(text, Term("%", term.children), bindings))
    return arithmetic, remainder


def observed_values(expression, rows):
    values = []
    for args, _, _ in rows:
        try:
            values.append(substitution(args)(expression.term))
        except ArithmeticError:
            values.append(None)
    return tuple(values)


def predicates(names, remainder, rows, mismatch, safe=None):
    """Filter guards using both affected and preserved cases before compiling edits."""
    def covers(mask):
        if safe is None:
            return mask == mismatch
        return all((flag or not affected) and (permitted or not flag)
                   for flag, affected, permitted in zip(mask, mismatch, safe, strict=True))

    inputs = {name.text: observed_values(name, rows) for name in names}
    for left, right in combinations(names, 2):
        for operator in ("<", ">", "==", "!="):
            term = Term(operator, (Term("parameter", value=0), Term("parameter", value=1)))
            values = zip(inputs[left.text], inputs[right.text], strict=True)
            if covers(tuple(substitution(args)(term) for args in values)):
                yield f"{left.text} {operator} {right.text}", (*left.bindings, *right.bindings)
    simple = []
    for feature in (*remainder, *names):
        values = observed_values(feature, rows)
        if any(value is None for value in values):
            continue
        ordered = sorted(set(values))
        boundaries = [left for left, right in zip(ordered, ordered[1:]) if right - left == 1]
        observed = [(op, 0) for op in ("==", "!=", "<", ">")]
        observed.extend((op, bound) for bound in boundaries for op in ("<=", ">"))
        if len({value for value, affected in zip(values, mismatch, strict=True) if affected}) == 1:
            observed.append(("==", next(value for value, affected in zip(values, mismatch, strict=True) if affected)))
        for operator, bound in dict.fromkeys(observed):
            if not INT_MIN < bound <= INT_MAX:
                continue
            term = Term(operator, (Term("parameter", value=0), Term("literal", value=bound)))
            mask = tuple(substitution((value,))(term) for value in values)
            if not all(flag for flag, affected in zip(mask, mismatch, strict=True) if affected):
                continue
            text = f"({feature.text}) {operator} {bound}"
            if covers(mask):
                yield text, feature.bindings
            elif not all(mask) and len(simple) < MAX_PREDICATES:
                simple.append((text, feature.bindings, mask))

    for (left, left_keys, lhs), (right, right_keys, rhs) in combinations(simple, 2):
        if lhs != rhs and covers(tuple(a and b for a, b in zip(lhs, rhs, strict=True))):
            yield f"({left}) && ({right})", (*left_keys, *right_keys)


def alternate_results(original, expressions, affected):
    wanted = tuple(want for _, _, want in affected)
    for candidate in expressions:
        if candidate.text != original and observed_values(candidate, affected) == wanted:
            yield candidate.text, candidate.bindings
    if len(set(wanted)) == 1 and INT_MIN < wanted[0] <= INT_MAX:
        yield str(wanted[0]), ()
    # A one-unit correction retains the existing expression on the adjusted path.
    if all(type(value) is int for _, value, _ in affected):
        deltas = {want - value for _, value, want in affected}
        if deltas in ({-1}, {1}):
            yield f"({original}) {'+' if deltas == {1} else '-'} 1", ()


def piecewise_sites(context, program, model, entry, examples):
    if len(examples) < 2 or len(examples) > MAX_EXAMPLES:
        return []
    item = next(row for row in program.functions if row.function.name == entry)
    if item.function.return_type != "int" or not item.flow.complete:
        return []
    witnesses = return_examples(program, model, entry, examples)
    return piecewise_from_rows(context, program, item, witnesses,
                               lambda block: local_expressions(context, program, item, block))


def piecewise_from_rows(context, program, item, witnesses, expressions_for, *, equivalent=False):
    ordinal = next(row.node_id for row in context.nodes if row.node is item.function)
    entry = item.function.name
    sites = []
    for block in item.flow.graph.blocks:
        rows = witnesses.get(block.id, ())
        mismatch = tuple(type(value) is not int or value != want for _, value, want in rows)
        if not any(mismatch) or all(mismatch):
            continue
        names, expressions, remainder = expressions_for(block)
        original = context.text(block.expression.span)
        affected = [row for row, flag in zip(rows, mismatch, strict=True) if flag]
        alternatives = (*names, *expressions)
        branches = list(dict.fromkeys(alternate_results(original, alternatives, affected)))
        if not branches:
            continue
        statement = context.text(block.syntax.span)
        cfg = block_identity(ordinal, block.id)
        seen = set()
        if equivalent:
            # The alternative may also take a path whose original output it preserves.
            safe = {expression.text: tuple(got == want for got, (_, _, want)
                                           in zip(observed_values(expression, rows), rows, strict=True))
                    for expression in alternatives}
            for value, keys in branches:
                if not keys and value.lstrip("-").isdigit():
                    safe[value] = tuple(int(value) == want for _, _, want in rows)
            choices = ((condition, keys, value, value_keys)
                       for value, value_keys in branches
                       for condition, keys in predicates(names, remainder, rows, mismatch, safe.get(value)))
        else:
            choices = ((condition, keys, value, value_keys)
                       for condition, keys in predicates(names, remainder, rows, mismatch)
                       for value, value_keys in branches)
        for condition, keys, value, value_keys in choices:
            if monotonic() >= program.deadline:
                raise ProjectionLimit
            edit = f"{{ if ({condition}) return {value}; {statement} }}"
            if edit in seen:
                continue
            seen.add(edit)
            bindings = tuple(binding_identity(key) for key in sorted(set(keys + value_keys)))
            sites.append(Site(PIECEWISE, Edit(block.syntax.span, edit), entry, cfg, bindings))
            if len(sites) == MAX_SITES:
                return sites
    return sites
