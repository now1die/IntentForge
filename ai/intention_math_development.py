"""Shared development entry point for checked mathematical repair."""
from analysis_evidence.dataflow import effects
from analysis_evidence.identity import binding_identity, block_identity
from analysis_evidence.semantic_state import propagate
from compiler import ast_nodes as ast
from compiler.symbol_table import INT_TYPE

from . import intention_accumulator_repair as accumulator
from . import intention_affine_returns as affine
from . import intention_guard_boundaries as guard
from .intention_candidates import Edit
from .intention_context import ast_children
from .intention_phase15_bounded import bounded_models, bounded_values
from .intention_phase15_semantic import Site, search
from .intention_phase8 import ProjectionLimit

OPERAND = "initialized_operand_substitution"
RETURN = "alternate_return_expression"
ARITHMETIC = {"+", "-", "*", "/", "%"}
MAX_STRUCTURAL_SITES = 8


def arithmetic_operands(expression):
    if isinstance(expression, ast.BinaryExpression) and expression.operator in ARITHMETIC:
        for _, child in ast_children(expression):
            if isinstance(child, ast.Identifier):
                yield child
            yield from arithmetic_operands(child)


def alternatives(context, program, model):
    """Enumerate edits using lexical bindings and facts at the target CFG block."""
    index = program.bindings
    ordinals = {id(row.node): row.node_id for row in context.nodes}
    found = []
    for item in program.functions:
        name = item.function.name
        if name not in model.models or not item.flow.complete:
            continue
        states, _ = propagate(item, index, program.deadline)
        if states is None:
            raise ProjectionLimit
        blocks = [block for block in item.flow.graph.blocks if block.id in states and block.expression is not None]
        returns = [block for block in blocks if block.kind == "return"]
        ordinal = ordinals[id(item.function)]
        for block in blocks:
            expression = block.expression
            if isinstance(expression, ast.ExpressionStatement):
                expression = expression.expression
            if isinstance(expression, ast.Assignment):
                expression = expression.value
            elif isinstance(expression, ast.VariableDeclaration):
                expression = expression.initializer
            cfg = block_identity(ordinal, block.id)
            initialized = states[block.id].must

            for operand in arithmetic_operands(expression):
                visible = context.visible_at(operand.span.start.offset)
                old = index.identifiers.get(id(operand))
                if old is None or old.type != INT_TYPE or old.id in index.globals:
                    continue
                for symbol in visible.values():
                    if (symbol.id != old.id and symbol.type == INT_TYPE and symbol.id not in index.globals
                            and (symbol.id, None) in initialized):
                        found.append(Site(OPERAND, Edit(operand.span, symbol.name), name, cfg,
                                          (binding_identity(old.id), binding_identity(symbol.id))))
                        if len(found) == MAX_STRUCTURAL_SITES:
                            return found
            if block.kind != "return" or item.function.return_type != "int":
                continue
            visible = context.visible_at(expression.span.start.offset)
            for donor in returns:
                other = donor.expression
                if donor is block or not isinstance(other, (ast.BinaryExpression, ast.Identifier)):
                    continue
                other_text = context.text(other.span)
                if other_text == context.text(expression.span):
                    continue
                accessed = effects(other, index)
                if accessed.calls or accessed.writes or accessed.array_access or not accessed.reads:
                    continue
                if not all(key not in index.globals and (key, None) in initialized
                           and visible.get(index.symbols[key].name) == index.symbols[key]
                           and item.flow.for_binding(block.id, key) == item.flow.for_binding(donor.id, key)
                           for key in accessed.reads):
                    continue
                found.append(Site(RETURN, Edit(expression.span, other_text), name, cfg,
                                  (block_identity(ordinal, donor.id),
                                   *(binding_identity(key) for key in sorted(accessed.reads)))))
                if len(found) == MAX_STRUCTURAL_SITES:
                    return found
    return found


def checked_candidate_values(model, entry, vectors, *, strict):
    """Stop projecting a candidate after a typed result already rejects it."""
    if not strict or not isinstance(vectors, dict):
        return bounded_values(model, entry, vectors, strict=strict)
    values = []
    for args, expected in vectors.items():
        value, = bounded_values(model, entry, (args,), strict=True)
        values.append(value)
        if type(value) is not type(expected) or value != expected:
            break
    return values


def experiment_mathematical(source, entry, examples=(), *, bounds=None, precondition=None, return_expression=None):
    def run(code, target, labels, *, specification_id=None, **constraints):
        def discover(context, program, model):
            entry_name = target if target is not None else context.parsed.ast.functions[0].name
            sites = guard.guard_sites(context, program, entry_name, labels)
            item = next((row for row in program.functions if row.function.name == entry_name), None)
            loops = item is not None and any(block.kind == "loop_header" for block in item.flow.graph.blocks)
            if loops:
                sites.extend(accumulator.accumulator_sites(context, program, entry_name, labels))
            else:
                sites.extend(affine.affine_sites(context, program, entry_name, labels))
            sites.extend(alternatives(context, program, model))
            return sites

        operators = {affine.OPERATOR, accumulator.OPERATOR, guard.OPERATOR, OPERAND, RETURN}
        return search(code, target, labels, allowed=operators, augment=discover, model_for=bounded_models,
                      values_for=checked_candidate_values,
                      specification_id=["mathematical-development", specification_id], **constraints)

    if bounds is not None or precondition is not None or return_expression is not None:
        if bounds is None or not isinstance(return_expression, str) or (
                precondition is not None and not isinstance(precondition, str)):
            return {"status": "invalid_contract", "decision": "ABSTAIN", "candidates": []}
        return affine.experiment_affine_contract(source, entry, bounds, return_expression, examples=examples,
                                                 precondition=precondition, runner=run)
    return run(source, entry, examples)
