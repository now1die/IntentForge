"""Versioned, source-linked program evidence built by the existing Mini-C analyses."""
from time import monotonic
from typing import Literal

from pydantic import Field

from ai.intention_context import build_context
from compiler import ast_nodes as ast

from .array_regions import ArrayReadPrecondition, ArrayRegion, read_preconditions, regions
from .contract import Span
from .function_summary import analyze_program, recursive_relation
from .global_postconditions import postconditions
from .identity import SourceIdentity, analysis_identity, binding_identity, block_identity, edge_identity, node_identity, source_revision
from .intelligence_contract import Record
from .interprocedural import contracts
from .loop_invariants import LoopInvariant, invariants
from .return_contracts import ReturnContract, return_contracts
from .semantic_state import propagate
from .source_map import SourceMap

MAX_DEPENDENCIES = 1000
MAX_SEMANTIC_NODES = 1200
MAX_ARRAY_STATES = 96


class SyntaxNode(Record):
    id: str
    parent: str | None
    kind: str
    span: Span
    binding: str | None
    type_name: str | None


class Binding(Record):
    id: str
    name: str
    kind: str
    type_name: str
    scope: str
    declaration: Span
    extent: int | None
    references: list[str]
    name_span: Span | None = None


class ArrayState(Record):
    binding: str
    capacity: int
    initialized_prefix: int
    definitely_initialized: list[int]
    possibly_initialized: list[int]


class ProgramBlock(Record):
    id: str
    ordinal: int
    ast: str
    kind: str
    span: Span
    reachable: bool
    initialization: dict[str, str]
    assumptions: list[tuple[str, str, int, str, str]]
    array_state: list[ArrayState] = Field(default_factory=list)


class ProgramEdge(Record):
    id: str
    source: str
    target: str
    kind: str


class Dependency(Record):
    definition: str
    use: str
    binding: str
    modality: Literal["may"] = "may"


class ArgumentMapping(Record):
    position: int
    parameter: str | None
    dependencies: list[str]
    span: Span | None = None


class CallEffects(Record):
    reads: list[str]
    writes: list[str]
    established_values: dict[str, bool | int] = Field(default_factory=dict)


class CallSite(Record):
    target: str | None
    span: Span
    arguments: list[ArgumentMapping]
    feeds_return: bool
    callee_result_inputs: list[int] | None
    callee_global_effects: CallEffects | None = None


class FunctionEvidence(Record):
    id: str
    name: str
    span: Span
    blocks: list[ProgramBlock]
    edges: list[ProgramEdge]
    dependencies: list[Dependency]
    call_sites: list[CallSite]
    return_parameter_inputs: list[int]
    global_reads: list[str]
    global_writes: list[str]
    recursion: str
    recursive_component: list[str]
    effects_unknown: bool
    complete: bool
    global_postconditions: dict[str, bool | int] = Field(default_factory=dict)
    loop_invariants: list[LoopInvariant] = Field(default_factory=list)
    array_regions: list[ArrayRegion] = Field(default_factory=list)
    array_read_preconditions: list[ArrayReadPrecondition] = Field(default_factory=list)
    successful_int_return: ReturnContract | None = None


class ProgramEvidence(Record):
    schema_version: Literal[1] = 1
    source: SourceIdentity
    analysis: str
    status: str
    nodes: list[SyntaxNode] = Field(default_factory=list)
    bindings: list[Binding] = Field(default_factory=list)
    functions: list[FunctionEvidence] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)


def recursive_components(call_graph, complete):
    """Mutual reachability over the admitted, bounded direct call graph."""
    if not complete:
        return {}
    reach = {}
    for start, targets in call_graph.items():
        pending = set(targets)
        visited = set()
        while pending:
            name = pending.pop()
            if name not in visited and name in call_graph:
                visited.add(name)
                pending.update(call_graph[name] - visited)
        reach[start] = visited
    return {
        name: sorted(member for member in reachable if name in reach[member])
        for name, reachable in reach.items()
    }


def array_state(binding, capacity, state):
    definite = [cell for cell in range(capacity) if (binding, cell) in state.must]
    possible = [cell for cell in range(capacity) if (binding, cell) in state.may]
    present = set(definite)
    prefix = next((cell for cell in range(capacity) if cell not in present), capacity)
    return ArrayState(binding=binding_identity(binding), capacity=capacity, initialized_prefix=prefix,
                      definitely_initialized=definite, possibly_initialized=possible)


def inspect(source):
    revision = source_revision(source)
    identity = SourceIdentity(language="mini-c", file="main.mc", revision=revision)
    context = build_context(source)
    mapper = SourceMap(source, identity.file)
    admission = analyze_program(context, monotonic() + .35)
    ordinal = {id(row.node): row.node_id for row in context.nodes}
    index = admission.bindings
    nodes = []
    bindings = {}
    references = {}
    for row in context.nodes[:MAX_SEMANTIC_NODES]:
        node = row.node
        symbol = index.identifiers.get(id(node)) if index else None
        if index and isinstance(node, (ast.VariableDeclaration, ast.ArrayDeclaration, ast.Parameter, ast.FunctionDefinition)):
            key = index.declaration(node)
            symbol = index.symbols.get(key) if key else None
        key = binding_identity(symbol.id) if symbol else None
        if key and isinstance(node, ast.Identifier):
            references.setdefault(key, []).append(node_identity(row.node_id))
        observed = context.semantic.expression_types.get(id(node)) if context.semantic else None
        observed = observed or (symbol.type if symbol else None)
        nodes.append(SyntaxNode(id=node_identity(row.node_id), parent=node_identity(row.parent_id) if row.parent_id is not None else None,
                                kind=type(node).__name__, span=mapper.span(node.span), binding=key,
                                type_name=observed.display() if observed else None))
    if index:
        tokens = context.parsed.tokens
        token_indices = {token.offset: offset for offset, token in enumerate(tokens)}
        for symbol in index.symbols.values():
            key = binding_identity(symbol.id)
            start = token_indices.get(symbol.declaration_span.start.offset)
            name = next((token for token in tokens[start:start + 2]
                         if token.type == "IDENTIFIER" and token.lexeme == symbol.name), None) if start is not None else None
            bindings[key] = Binding(id=key, name=symbol.name, kind=symbol.kind.value, scope=symbol.scope_id,
                                    type_name=symbol.type.display(), declaration=mapper.span(symbol.declaration_span),
                                    extent=symbol.array_size, references=references.get(key, []),
                                    name_span=mapper.span(name.span) if name else None)
    summaries, summaries_complete = contracts(admission, {}, admission.deadline)
    global_values = postconditions(admission, summaries)
    call_syntax = {row.node.span.start.offset: row.node for row in context.nodes
                   if isinstance(row.node, ast.FunctionCall)}
    call_graph = {row.function.name: row.direct_calls() for row in admission.functions}
    components = recursive_components(call_graph, admission.status == "AVAILABLE")
    functions, remaining, array_budget = [], MAX_DEPENDENCIES, MAX_ARRAY_STATES
    states_by_function = {}
    for item in admission.functions:
        function, flow = item.function, item.flow
        fn = ordinal[id(function)]
        cfg = flow.graph
        states, arrays = propagate(item, index, admission.deadline)
        states_by_function[function.name] = states
        state_complete = states is not None
        blocks, dependencies = [], []
        truncated = False
        for block in cfg.blocks:
            current = block_identity(fn, block.id)
            state = states.get(block.id) if states is not None else None
            reads = sorted(flow.effects[block.id].reads)
            initialization = {}
            cells = []
            if state and state_complete:
                for key in reads:
                    if index.symbols[key].kind.value not in {"array", "function"} and key not in index.globals:
                        initialization[binding_identity(key)] = state.initialization((key, None))
                effect = flow.effects[block.id]
                referenced_arrays = (effect.reads | effect.writes) & arrays.keys()
                if isinstance(block.syntax, ast.ArrayDeclaration):
                    referenced_arrays.discard(index.declaration(block.syntax))
                for key in sorted(referenced_arrays):
                    if not array_budget:
                        truncated = True
                        break
                    array_budget -= 1
                    cells.append(array_state(key, arrays[key], state))
            blocks.append(ProgramBlock(id=current, ordinal=block.id, ast=node_identity(ordinal[id(block.syntax)]),
                                       kind=block.kind, span=mapper.span(block.syntax.span),
                                       reachable=block.id in item.reachable, initialization=initialization,
                                       assumptions=[(binding_identity(k), op, v, block_identity(fn, site), outcome)
                                                    for k, op, v, site, outcome in sorted(state.paths)]
                                       if state and state_complete else [], array_state=cells))
            if block.id not in item.reachable:
                continue
            for key in reads:
                for origin in sorted(flow.use_defs(block.id, key)):
                    if not remaining:
                        truncated = True
                        break
                    remaining -= 1
                    dependencies.append(Dependency(definition=block_identity(fn, origin.site), use=current,
                                                   binding=binding_identity(key)))
        edges = [ProgramEdge(id=edge_identity(fn, row.source, row.target, row.kind), source=block_identity(fn, row.source),
                             target=block_identity(fn, row.target), kind=row.kind) for row in cfg.edges]
        summary = summaries[function.name]
        calls = []
        for call in summary["call_sites"]:
            syntax = call_syntax[call["span"]["start"]["offset"]]
            callee = summaries.get(call["target"])
            known_effects = None
            if callee and not callee["effects_unknown"]:
                known_effects = CallEffects(
                    reads=[binding_identity(key) for key in callee["possible_global_reads"]],
                    writes=[binding_identity(key) for key in callee["possible_global_writes"]],
                    established_values={binding_identity(key): value
                                        for key, value in global_values.get(call["target"], {}).items()},
                )
            calls.append(CallSite(
                target=call["target"], span=mapper.span(syntax.span),
                arguments=[ArgumentMapping(
                    position=row["position"], parameter=row["parameter"],
                    dependencies=[binding_identity(key) for key in row["dependencies"]],
                    span=mapper.span(syntax.arguments[row["position"]].span),
                ) for row in call["arguments"]],
                feeds_return=call["feeds_return"], callee_result_inputs=call["callee_result_inputs"],
                callee_global_effects=known_effects,
            ))
        functions.append(FunctionEvidence(id=node_identity(fn), name=function.name, span=mapper.span(function.span),
                                          blocks=blocks, edges=edges, dependencies=dependencies, call_sites=calls,
                                          return_parameter_inputs=summary["return_parameter_inputs"],
                                          global_reads=[binding_identity(key) for key in summary["possible_global_reads"]],
                                          global_writes=[binding_identity(key) for key in summary["possible_global_writes"]],
                                          recursion=recursive_relation(function.name, call_graph),
                                          recursive_component=components.get(function.name, []),
                                          effects_unknown=summary["effects_unknown"],
                                          global_postconditions={binding_identity(key): value
                                                                 for key, value in global_values.get(function.name, {}).items()},
                                          loop_invariants=list(invariants(item, states, index, arrays, fn)) if states is not None else [],
                                          array_regions=list(regions(item, states, index, arrays, fn, admission.deadline))
                                          if states is not None and arrays else [],
                                          array_read_preconditions=list(
                                              read_preconditions(item, states, index, arrays, fn, admission.deadline)
                                          ) if states is not None and arrays and flow.complete else [],
                                          complete=flow.complete and summary["complete"] and state_complete and not truncated))
    proven_returns = return_contracts(admission, states_by_function, ordinal)
    functions = [function.model_copy(update={"successful_int_return": proven_returns[function.name]})
                 if function.name in proven_returns else function for function in functions]
    status = admission.status if summaries_complete and all(row.complete for row in functions) else "ANALYSIS_LIMITED"
    return ProgramEvidence(source=identity, analysis=analysis_identity(revision, "program-v1"), status=status,
                           nodes=nodes, bindings=list(bindings.values()), functions=functions,
                           limitations=["Dependencies are conservative may facts.",
                                        "Array-cell aliases and unsupported call effects are conservative.",
                                        "Array initialization describes local fixed arrays of up to 32 cells at block entry.",
                                        "An initialized prefix is a lower bound, not an inferred logical length."])
