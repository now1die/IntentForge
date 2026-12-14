"""Checked, source-bound proposals for shared signs and explicit scalar state."""
from collections import defaultdict
from time import monotonic

from analysis_evidence.dataflow import Definition
from analysis_evidence.identity import binding_identity, block_identity
from compiler import ast_nodes as ast
from compiler.symbol_table import INT_TYPE

from .intention_candidates import Edit, point
from .intention_context import ast_children
from .intention_phase15_semantic import Site
from .intention_phase8 import ProjectionLimit
from .specification import INT_MIN

NORMALIZE_SIGN = "normalize_shared_sign"
RESET_STATE = "restore_saved_state"
ISOLATE_STATE = "isolate_state_update"
OPERATORS = {NORMALIZE_SIGN, RESET_STATE, ISOLATE_STATE}
MAX_SITES = 12


def walk(node):
    if node is not None:
        yield node
        for _, child in ast_children(node):
            yield from walk(child)


def scalar_binding(node, index):
    if isinstance(node, ast.Identifier):
        symbol = index.identifiers.get(id(node))
        if symbol is not None and symbol.type == INT_TYPE and symbol.id not in index.globals:
            return symbol.id
    return None


def payload(statement):
    if isinstance(statement, ast.ExpressionStatement):
        return payload(statement.expression)
    if isinstance(statement, ast.VariableDeclaration):
        return statement.initializer
    if isinstance(statement, ast.Assignment) and statement.operator == "=":
        return statement.value
    return statement


def sign_sites(item, index, blocks, states, site):
    """Normalize a single reaching divisor also used to rescale a result."""
    denominators = defaultdict(list)
    multipliers = defaultdict(list)
    top_level = {id(statement) for statement in item.function.body.statements}
    for block in blocks:
        for node in walk(block.expression):
            if not isinstance(node, ast.BinaryExpression):
                continue
            if node.operator == "/":
                key = scalar_binding(node.right, index)
                if key is not None:
                    denominators[key].append(block)
            if node.operator == "*":
                for child in (node.left, node.right):
                    key = scalar_binding(child, index)
                    if key is not None:
                        multipliers[key].append(block)
    for key, divisors in denominators.items():
        first = min(divisors, key=lambda block: block.syntax.span.start.offset)
        if (key, None) not in states[first.id].must or id(first.syntax) not in top_level:
            continue
        start = first.syntax.span.start
        reaching = item.flow.for_binding(first.id, key)
        later = multipliers[key]
        if not reaching or not later or any(
            block.syntax.span.start.offset < start.offset
            or item.flow.for_binding(block.id, key) != reaching
            or key in item.flow.effects[block.id].writes
            for block in (*divisors, *later)
        ):
            continue
        name = index.symbols[key].name
        guard = f"if ({name} < 0 && {name} != {INT_MIN}) {name} = -{name};\n"
        yield site(NORMALIZE_SIGN, first, point(start), guard, key)


def stable_at(item, index, context, block, key, initialized):
    symbol = index.symbols[key]
    return (key, None) in initialized and context.visible_at(block.expression.span.start.offset).get(symbol.name) == symbol


def saved_scalars(item, index, blocks):
    for block in blocks:
        node = block.syntax
        if isinstance(node, ast.VariableDeclaration) and node.type_name == "int":
            original = scalar_binding(node.initializer, index)
            saved = index.declaration(node)
            if original is not None and saved is not None:
                yield block, saved, original


def loop_seed(item, index, block, call, live, reaching):
    """Resolve a loop-carried call result to its unique pre-loop seed."""
    feedback = Definition(block.id, live)
    if len(reaching) != 2 or feedback not in reaching or payload(block.syntax) is not call:
        return None
    (origin,) = (item.flow.graph.blocks[row.site] for row in reaching if row != feedback)
    seed = scalar_binding(payload(origin.syntax), index)
    if seed is not None and seed != live:
        before = item.flow.for_binding(origin.id, seed)
        if before and before == item.flow.for_binding(block.id, seed):
            return seed
    return None


def repeated_call_sites(context, item, index, block, states, snapshots, site):
    for call in walk(block.expression):
        if not isinstance(call, ast.FunctionCall) or not isinstance(call.callee, ast.Identifier):
            continue
        for position, argument in enumerate(call.arguments):
            live = scalar_binding(argument, index)
            if live is None or (live, None) not in states[block.id].must:
                continue
            reaching = item.flow.for_binding(block.id, live)
            reset = loop_seed(item, index, block, call, live, reaching)
            if reset is not None and stable_at(item, index, context, block, reset, states[block.id].must):
                yield site(RESET_STATE, block, argument.span, index.symbols[reset].name, live, reset)
            if len(reaching) != 1 or reaching[0].site == block.id:
                continue
            producer = item.flow.graph.blocks[reaching[0].site]
            earlier = payload(producer.syntax)
            if (not isinstance(earlier, ast.FunctionCall) or not isinstance(earlier.callee, ast.Identifier)
                    or earlier.callee.name != call.callee.name or position >= len(earlier.arguments)):
                continue
            seed = scalar_binding(earlier.arguments[position], index)
            if seed is None:
                continue
            seed_at_call = item.flow.for_binding(producer.id, seed)
            if not seed_at_call:
                continue
            possible = []
            if seed != live and item.flow.for_binding(block.id, seed) == seed_at_call:
                possible.append(seed)
            possible.extend(saved for declared, saved, original in snapshots
                            if original == seed and item.flow.for_binding(declared.id, seed) == seed_at_call
                            and item.flow.for_binding(block.id, saved) == (Definition(declared.id, saved),))
            for key in possible:
                if stable_at(item, index, context, block, key, states[block.id].must):
                    yield site(RESET_STATE, block, argument.span, index.symbols[key].name, live, key)


def isolated_update_sites(context, item, index, blocks, states, snapshots, site):
    """Recognize an inlined state transfer with an unused copy of its seed."""
    headers = [block for block in blocks if block.kind == "loop_header"]
    returns = [block for block in blocks if block.kind == "return"]
    for block in blocks:
        node = payload(block.syntax)
        if not isinstance(node, ast.UpdateExpression):
            continue
        live = scalar_binding(node.operand, index)
        if live is None or (live, None) not in states[block.id].must:
            continue
        for loop in headers:
            body = loop.syntax.body.span
            if not (body.start.offset <= node.span.start.offset < body.end.offset
                    and live not in item.flow.effects[loop.id].reads
                    and any(row.expression.span.start.offset >= body.end.offset
                            and live in item.flow.effects[row.id].reads for row in returns)):
                continue
            for declared, saved, original in snapshots:
                if original != live or any(saved in item.flow.effects[row.id].reads for row in blocks):
                    continue
                before = set(item.flow.for_binding(declared.id, live))
                if (not before or set(item.flow.for_binding(block.id, live)) != before | {Definition(block.id, live)}
                        or item.flow.for_binding(block.id, saved) != (Definition(declared.id, saved),)
                        or not stable_at(item, index, context, block, saved, states[block.id].must)):
                    continue
                yield site(ISOLATE_STATE, block, node.operand.span, index.symbols[saved].name, live, saved)


def normalization_sites(context, program, model, facts):
    sites = []
    ordinals = {id(row.node): row.node_id for row in context.nodes}
    index = program.bindings
    for item in program.functions:
        name = item.function.name
        if name not in model.models or not item.flow.complete:
            continue
        states, _ = facts(item, index, program.deadline)
        if states is None:
            raise ProjectionLimit
        blocks = [block for block in item.flow.graph.blocks if block.id in states and block.expression is not None]
        snapshots = tuple(saved_scalars(item, index, blocks))
        ordinal = ordinals[id(item.function)]

        def site(operator, block, span, replacement, *keys):
            return Site(operator, Edit(span, replacement), name, block_identity(ordinal, block.id),
                        tuple(binding_identity(key) for key in keys))

        sites.extend(sign_sites(item, index, blocks, states, site))
        sites.extend(isolated_update_sites(context, item, index, blocks, states, snapshots, site))
        for block in blocks:
            if monotonic() >= program.deadline:
                raise ProjectionLimit
            sites.extend(repeated_call_sites(context, item, index, block, states, snapshots, site))
    return list(dict.fromkeys(sites))[:MAX_SITES]
