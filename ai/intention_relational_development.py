"""Checked return-state witnesses and coordinated development-only edit proposals."""
from collections import defaultdict
from itertools import product
from time import monotonic

from analysis_evidence.dataflow import effects
from analysis_evidence.identity import binding_identity, block_identity
from analysis_evidence.semantic_state import propagate
from compiler import ast_nodes as ast
from compiler.symbol_table import INT_TYPE

from .intention_candidates import Edit
from .intention_phase15_bounded import BoundedProgress, BoundedProjection
from .intention_phase15_semantic import Site, select_models
from .intention_phase8 import ProjectionLimit, Term, signed
from .intention_phase95_flow import project
from .intention_piecewise_development import (
    Expression, MAX_EXAMPLES, MAX_EXPRESSIONS, alternate_results, piecewise_from_rows,
    projected_expressions,
)

BOUNDARY = "coordinated_boundary"
ADJUST_RETURN = "coordinated_return"
PATH_RETURN = "path_return_alternative"
INCLUSIVITY = {"<": "<=", "<=": "<", ">": ">=", ">=": ">"}
MAX_BUNDLES = 8
MAX_EXIT_ALTERNATIVES = 3


class ObservedProjection(BoundedProjection):
    """Retain the original lexical-to-scalar slot map while compiling each function."""

    def __init__(self, context, program):
        super().__init__(context, program)
        self.slots = {}

    def scalar(self, node, *args, **kwargs):
        if self.compiling and self.compiling[-1] not in self.slots:
            self.slots[self.compiling[-1]] = {key: term.value for key, term in self.layout.items()}
        return super().scalar(node, *args, **kwargs)


def development_models(context, entry, deadline):
    return select_models(context, entry, deadline, projection=ObservedProjection)


def forwarded_return(item, program, block):
    """Identify a direct returned call or one stored in a definitely assigned local."""
    value = block.expression
    if isinstance(value, ast.Identifier):
        symbol = program.bindings.identifiers.get(id(value))
        definitions = item.flow.for_binding(block.id, symbol.id) if symbol else ()
        if len(definitions) != 1:
            return None
        declaration = item.flow.graph.blocks[definitions[0].site].syntax
        if not isinstance(declaration, ast.VariableDeclaration):
            return None
        value = declaration.initializer
    offset = 0
    if (isinstance(value, ast.BinaryExpression) and value.operator in {"+", "-"}
            and isinstance(value.right, ast.Literal) and type(value.right.value) is int):
        offset = value.right.value * (1 if value.operator == "+" else -1)
        value = value.left
    if isinstance(value, ast.FunctionCall) and isinstance(value.callee, ast.Identifier):
        return value.callee.name, offset
    return None


def observed_sample(model, entry, arguments):
    visits = defaultdict(list)

    def observe(name, site, facts):
        visits[name].append((site, dict(facts)))

    sample = project(model, entry, arguments, observer=BoundedProgress(model, strict=False),
                     observe_return=observe)
    return sample, visits


def witnesses(program, model, entry, examples, *, samples=None):
    """Project only supplied examples and keep return facts on their observed paths."""
    entry_item = model.functions[entry]
    targets = {block.id: forwarded_return(entry_item, program, block)
               for block in entry_item.flow.graph.blocks
               if block.kind == "return" and block.id in entry_item.reachable}
    by_function = defaultdict(lambda: defaultdict(list))
    for example in examples:
        if samples is None:
            sample, visits = observed_sample(model, entry, example.args)
        else:
            sample, visits = samples[example.args]
        if len(visits[entry]) != 1:
            continue
        site, facts = visits[entry][0]
        by_function[entry][site].append((facts, sample.value, example.expected_return))
        target = targets[site]
        if target is None or type(sample.value) is not int:
            continue
        callee, offset = target
        if len(visits[callee]) == 1:
            site, facts = visits[callee][0]
            try:
                observed = signed(sample.value - offset)
                expected = signed(example.expected_return - offset)
            except ArithmeticError:
                continue
            by_function[callee][site].append((facts, observed, expected))
    return by_function


def return_expressions(context, program, model, item, block, initialized):
    """Use initialized, visible integer state from the actual projected return."""
    slots = model.slots[item.function.name]
    visible = context.visible_at(block.expression.span.start.offset)
    reads = effects(block.expression, program.bindings).reads
    eligible = [symbol for symbol in visible.values()
                if symbol.type == INT_TYPE and symbol.id in slots and (symbol.id, None) in initialized]
    eligible.sort(key=lambda symbol: symbol.id not in reads)
    available = {symbol.id: Term("parameter", value=slots[symbol.id]) for symbol in eligible[:MAX_EXPRESSIONS]}
    names = [Expression(program.bindings.symbols[key].name, term, (key,)) for key, term in available.items()]
    arithmetic, remainder = projected_expressions(context, program, block.expression, available)
    return names, arithmetic, remainder


def relational_sites(context, program, model, observed, *, multi_exit=False, facts=propagate):
    sites = []
    bundles = []
    for name, rows in observed.items():
        item = model.functions[name]
        if item.function.return_type != "int" or not item.flow.complete:
            continue
        states, _ = facts(item, program.bindings, program.deadline)
        if states is None:
            raise ProjectionLimit

        def expressions_for(block):
            return return_expressions(context, program, model, item, block, states[block.id].must)

        piecewise = piecewise_from_rows(context, program, item, rows, expressions_for, equivalent=multi_exit)
        sites.extend(piecewise)
        if multi_exit:
            bundles.extend(multi_exit_bundles(context, program, item, rows, expressions_for, piecewise))
    return sites, bundles[:MAX_BUNDLES]


def multi_exit_bundles(context, program, item, rows, expressions_for, piecewise):
    """Pair locally justified alternatives at two distinct, observed CFG exits."""
    failing = [block_id for block_id, samples in rows.items()
               if any(got != want for _, got, want in samples)]
    if len(failing) != 2:
        return []
    ordinal = next(row.node_id for row in context.nodes if row.node is item.function)
    choices = []
    for block_id in sorted(failing):
        if monotonic() >= program.deadline:
            raise ProjectionLimit
        samples = rows[block_id]
        if len(samples) < 2:
            return []
        block = item.flow.graph.blocks[block_id]
        cfg = block_identity(ordinal, block_id)
        names, expressions, _ = expressions_for(block)
        original = context.text(block.expression.span)
        alternatives = [
            Site(PATH_RETURN, Edit(block.expression.span, value), item.function.name, cfg,
                 tuple(binding_identity(key) for key in keys))
            for value, keys in dict.fromkeys(alternate_results(original, (*names, *expressions), samples))
        ]
        guarded = [site for site in piecewise if site.evidence == cfg]
        choices.append((alternatives + guarded)[:MAX_EXIT_ALTERNATIVES])
    return list(product(*choices))[:MAX_BUNDLES]


def downstream_returns(graph, branch):
    """Find returns reachable from the two branch edges, including paths with assignments."""
    outgoing = graph.outgoing()
    pending = [edge.target for edge in outgoing[branch.id]]
    visited = {branch.id}
    while pending:
        site = pending.pop()
        if site in visited:
            continue
        visited.add(site)
        block = graph.blocks[site]
        if block.kind == "return":
            yield block
        else:
            pending.extend(edge.target for edge in outgoing[site])


def coordinated_sites(context, program, model, observed):
    bundles = []
    ordinals = {id(row.node): row.node_id for row in context.nodes}
    for name, rows in observed.items():
        item = model.functions[name]
        if item.function.return_type != "int":
            continue
        ordinal = ordinals[id(item.function)]
        graph = item.flow.graph
        for branch in graph.blocks:
            guard = branch.expression
            if (branch.kind != "branch" or branch.id not in item.reachable
                    or not isinstance(guard, ast.BinaryExpression) or guard.operator not in INCLUSIVITY):
                continue
            span = model.operator_span(guard)
            if span is None:
                continue
            keys = tuple(sorted(effects(guard, program.bindings).reads))
            guard_site = Site(BOUNDARY, Edit(span, INCLUSIVITY[guard.operator]), name,
                              block_identity(ordinal, branch.id), tuple(binding_identity(key) for key in keys))
            for block in downstream_returns(graph, branch):
                if monotonic() >= program.deadline:
                    raise ProjectionLimit
                if block.id not in rows:
                    continue
                deltas = {want - got for _, got, want in rows[block.id] if type(got) is int}
                for delta in (-1, 1):
                    if delta not in deltas:
                        continue
                    value = block.expression
                    text = context.text(value.span)
                    replacement = f"({text}) {'+' if delta == 1 else '-'} 1"
                    if (isinstance(value, ast.BinaryExpression)
                            and value.operator == ("-" if delta == 1 else "+")
                            and isinstance(value.right, ast.Literal) and type(value.right.value) is int
                            and value.right.value == 1):
                        replacement = context.text(value.left.span)
                    return_site = Site(ADJUST_RETURN, Edit(value.span, replacement), name,
                                       block_identity(ordinal, block.id), (guard_site.evidence,))
                    bundles.append((guard_site, return_site))
                    if len(bundles) == MAX_BUNDLES:
                        return bundles
    return bundles


def observe_constraints(program, model, entry, examples, *, samples=None):
    if not 2 <= len(examples) <= MAX_EXAMPLES or any(type(row.expected_return) is not int for row in examples):
        return {}
    return witnesses(program, model, entry, examples, samples=samples)
