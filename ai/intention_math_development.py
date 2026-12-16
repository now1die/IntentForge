"""Shared development entry point for checked mathematical repair."""
from analysis_evidence.dataflow import effects
from analysis_evidence.identity import binding_identity, block_identity
from analysis_evidence.semantic_state import propagate
from compiler import ast_nodes as ast
from compiler.symbol_table import INT_TYPE

from . import intention_accumulator_repair as accumulator
from . import intention_affine_returns as affine
from . import intention_guard_boundaries as guard
from . import intention_normalization_development as normalization_dev
from . import intention_boolean_development as boolean_dev
from . import intention_relational_development as relational_dev
from . import intention_quotient_development as quotient_dev
from .intention_candidates import Edit
from .intention_context import ast_children
from .intention_phase15_bounded import bounded_models, bounded_values
from .intention_phase15_semantic import SECONDS, Site, search
from .intention_phase8 import COMPARISONS, ProjectionLimit
from .intention_piecewise_development import ARITHMETIC, MAX_EXAMPLES, PIECEWISE, arithmetic_nodes, piecewise_sites

OPERAND = "initialized_operand_substitution"
RETURN = "alternate_return_expression"
EXPRESSION = "reaching_expression_substitution"
MAX_STRUCTURAL_SITES = 8
REPLAY_SECONDS = 2.0


def arithmetic_operands(expression, *, structural=False):
    if isinstance(expression, ast.BinaryExpression) and (
            expression.operator in ARITHMETIC or structural and expression.operator in COMPARISONS):
        for _, child in ast_children(expression):
            if isinstance(child, ast.Identifier):
                yield child
            yield from arithmetic_operands(child, structural=structural)


def alternatives(context, program, model, *, structural=False, facts=propagate):
    """Enumerate edits using lexical bindings and facts at the target CFG block."""
    index = program.bindings
    ordinals = {id(row.node): row.node_id for row in context.nodes}
    found = []
    expressions = []
    for item in program.functions:
        name = item.function.name
        if name not in model.models or not item.flow.complete:
            continue
        states, _ = facts(item, index, program.deadline)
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

            for operand in arithmetic_operands(expression, structural=structural):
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
                            return found + expressions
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
                    return found + expressions
            if structural and len(expressions) < MAX_STRUCTURAL_SITES:
                expressions.extend(expression_alternatives(context, index, item, block, blocks,
                                                           initialized, ordinal, MAX_STRUCTURAL_SITES - len(expressions)))
    return found + expressions


def expression_alternatives(context, index, item, target, blocks, initialized, ordinal, limit):
    """Reuse existing arithmetic from the same scope and reaching definitions."""
    visible = context.visible_at(target.expression.span.start.offset)
    original = context.text(target.expression.span)
    found = {}
    for donor in blocks:
        expression = donor.expression
        if isinstance(expression, ast.VariableDeclaration):
            expression = expression.initializer
        elif isinstance(expression, ast.ExpressionStatement) and isinstance(expression.expression, ast.Assignment):
            expression = expression.expression.value
        for node in arithmetic_nodes(expression):
            if donor is target:
                continue
            text = context.text(node.span)
            if text == original or text in found:
                continue
            accessed = effects(node, index)
            if (accessed.calls or accessed.writes or accessed.array_access or not accessed.reads
                    or not all(key not in index.globals and (key, None) in initialized
                               and visible.get(index.symbols[key].name) == index.symbols[key]
                               and item.flow.for_binding(target.id, key) == item.flow.for_binding(donor.id, key)
                               for key in accessed.reads)):
                continue
            found[text] = Site(EXPRESSION, Edit(target.expression.span, text), item.function.name,
                               block_identity(ordinal, target.id),
                               (block_identity(ordinal, donor.id),
                                *(binding_identity(key) for key in sorted(accessed.reads))))
            if len(found) == limit:
                return list(found.values())
    return list(found.values())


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


def experiment_mathematical(source, entry, examples=(), *, bounds=None, precondition=None, return_expression=None,
                            structural=True, relational=True, multi_exit=False, boolean=False,
                            normalize=False, reuse_facts=False, replay=False, quotients=False):
    use_relational = structural and relational
    use_multi_exit = use_relational and multi_exit
    use_quotients = use_relational and quotients
    use_boolean = use_relational and (boolean or normalize)
    use_normalization = use_boolean and normalize

    def run(code, target, labels, *, specification_id=None, **constraints):
        observed = {}
        exit_bundles = []
        state_cache = {}
        samples = {}

        def facts(item, index, deadline):
            if not reuse_facts:
                return propagate(item, index, deadline)
            name = item.function.name
            if name not in state_cache:
                state_cache[name] = propagate(item, index, deadline)
            return state_cache[name]

        def values_for(model, entry_name, vectors, *, strict):
            # The initial run and the relational witnesses use the same checked
            # observer and the same inputs. Candidate checks and probes stay fresh.
            if (reuse_facts and use_relational and not strict and 2 <= len(labels) <= MAX_EXAMPLES
                    and all(type(row.expected_return) is int for row in labels)):
                for args in vectors:
                    samples[args] = relational_dev.observed_sample(model, entry_name, args)
                return [samples[args][0].value for args in vectors]
            return checked_candidate_values(model, entry_name, vectors, strict=strict)

        def discover(context, program, model):
            entry_name = target if target is not None else context.parsed.ast.functions[0].name
            sites = guard.guard_sites(context, program, entry_name, labels)
            item = next((row for row in program.functions if row.function.name == entry_name), None)
            loops = item is not None and any(block.kind == "loop_header" for block in item.flow.graph.blocks)
            if loops:
                sites.extend(accumulator.accumulator_sites(context, program, entry_name, labels))
            else:
                sites.extend(affine.affine_sites(context, program, entry_name, labels))
            sites.extend(alternatives(context, program, model, structural=structural, facts=facts))
            if use_boolean and labels:
                sites.extend(boolean_dev.guard_sites(context, program, model, facts=facts))
            if use_normalization and labels:
                sites.extend(normalization_dev.normalization_sites(context, program, model, facts))
            if use_relational:
                observed.update(relational_dev.observe_constraints(program, model, entry_name, labels,
                                                                   samples=samples or None))
                state_sites, multi_exit_sites = relational_dev.relational_sites(
                    context, program, model, observed, multi_exit=use_multi_exit, facts=facts,
                )
                if use_quotients:
                    sites.extend(quotient_dev.quotient_sites(context, program, model, observed, facts))
                sites.extend(state_sites)
                exit_bundles.extend(multi_exit_sites)
            elif structural:
                sites.extend(piecewise_sites(context, program, model, entry_name, labels))
            return sites

        def bundles(context, program, model):
            if len(exit_bundles) == relational_dev.MAX_BUNDLES:
                return exit_bundles
            boundary = relational_dev.coordinated_sites(context, program, model, observed)
            return (exit_bundles + boundary)[:relational_dev.MAX_BUNDLES]

        operators = {affine.OPERATOR, accumulator.OPERATOR, guard.OPERATOR, OPERAND, RETURN, EXPRESSION, PIECEWISE,
                     relational_dev.BOUNDARY, relational_dev.ADJUST_RETURN, relational_dev.PATH_RETURN}
        identity = ("mathematical-relational-development" if use_relational else
                    "mathematical-structural-development" if structural else "mathematical-development")
        if use_multi_exit:
            identity += "-multi-exit"
        model_for = relational_dev.development_models if use_relational else bounded_models
        if use_boolean:
            identity += "-boolean"
            operators.add(boolean_dev.OPERATOR)
            model_for = boolean_dev.boolean_models
        if use_normalization:
            identity += "-normalization"
            operators.update(normalization_dev.OPERATORS)
        if use_quotients:
            identity += "-quotients"
            operators.update(quotient_dev.OPERATORS)
        if replay:
            identity += "-replay"
        return search(code, target, labels, allowed=operators, augment=discover,
                      augment_pairs=bundles if use_relational else None,
                      model_for=model_for,
                      values_for=values_for if reuse_facts else checked_candidate_values,
                      seconds=REPLAY_SECONDS if replay else SECONDS,
                      specification_id=[identity, specification_id], **constraints)

    if bounds is not None or precondition is not None or return_expression is not None:
        if bounds is None or not isinstance(return_expression, str) or (
                precondition is not None and not isinstance(precondition, str)):
            return {"status": "invalid_contract", "decision": "ABSTAIN", "candidates": []}
        return affine.experiment_affine_contract(source, entry, bounds, return_expression, examples=examples,
                                                 precondition=precondition, runner=run,
                                                 max_parameters=3 if use_relational else 2,
                                                 max_inputs=32 if use_relational else 16)
    return run(source, entry, examples)
