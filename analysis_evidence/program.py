"""Versioned, source-linked program evidence built by the existing Mini-C analyses."""
from time import monotonic
from typing import Literal

from pydantic import Field

from ai.intention_context import build_context
from compiler import ast_nodes as ast

from .contract import Span
from .function_summary import analyze_program, recursive_relation
from .identity import SourceIdentity, analysis_identity, binding_identity, block_identity, edge_identity, node_identity, source_revision
from .intelligence_contract import Record
from .interprocedural import contracts
from .semantic_state import propagate
from .source_map import SourceMap

MAX_DEPENDENCIES = 1000
MAX_SEMANTIC_NODES = 1200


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


class ProgramBlock(Record):
    id: str
    ordinal: int
    ast: str
    kind: str
    span: Span
    reachable: bool
    initialization: dict[str, str]
    assumptions: list[tuple[str, str, int, str, str]]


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


class CallSite(Record):
    target: str | None
    span: Span
    arguments: list[ArgumentMapping]
    feeds_return: bool
    callee_result_inputs: list[int] | None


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
    complete: bool


class ProgramEvidence(Record):
    schema_version: Literal[1] = 1
    source: SourceIdentity
    analysis: str
    status: str
    nodes: list[SyntaxNode] = Field(default_factory=list)
    bindings: list[Binding] = Field(default_factory=list)
    functions: list[FunctionEvidence] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)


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
        for symbol in index.symbols.values():
            key = binding_identity(symbol.id)
            bindings[key] = Binding(id=key, name=symbol.name, kind=symbol.kind.value, scope=symbol.scope_id,
                                    type_name=symbol.type.display(), declaration=mapper.span(symbol.declaration_span),
                                    extent=symbol.array_size, references=references.get(key, []))
    summaries, summaries_complete = contracts(admission, {}, admission.deadline)
    call_graph = {row.function.name: row.direct_calls() for row in admission.functions}
    functions, remaining = [], MAX_DEPENDENCIES
    for item in admission.functions:
        function, flow = item.function, item.flow
        fn = ordinal[id(function)]
        cfg = flow.graph
        states, _ = propagate(item, index, admission.deadline)
        state_complete = states is not None
        blocks, dependencies = [], []
        truncated = False
        for block in cfg.blocks:
            current = block_identity(fn, block.id)
            state = states.get(block.id) if states is not None else None
            reads = sorted(flow.effects[block.id].reads)
            initialization = {}
            if state and state_complete:
                for key in reads:
                    if index.symbols[key].kind.value not in {"array", "function"} and key not in index.globals:
                        initialization[binding_identity(key)] = state.initialization((key, None))
            blocks.append(ProgramBlock(id=current, ordinal=block.id, ast=node_identity(ordinal[id(block.syntax)]),
                                       kind=block.kind, span=mapper.span(block.syntax.span),
                                       reachable=block.id in item.reachable, initialization=initialization,
                                       assumptions=[(binding_identity(k), op, v, block_identity(fn, site), outcome)
                                                    for k, op, v, site, outcome in sorted(state.paths)]
                                       if state and state_complete else []))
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
        calls = [
            CallSite(target=call["target"], span=Span(file=identity.file, start=mapper.position(call["span"]["start"]["offset"]),
                                                    end=mapper.position(call["span"]["end"]["offset"])),
                     arguments=[ArgumentMapping(position=row["position"], parameter=row["parameter"],
                                                dependencies=[binding_identity(key) for key in row["dependencies"]])
                                for row in call["arguments"]],
                     feeds_return=call["feeds_return"], callee_result_inputs=call["callee_result_inputs"])
            for call in summary["call_sites"]
        ]
        functions.append(FunctionEvidence(id=node_identity(fn), name=function.name, span=mapper.span(function.span),
                                          blocks=blocks, edges=edges, dependencies=dependencies, call_sites=calls,
                                          return_parameter_inputs=summary["return_parameter_inputs"],
                                          global_reads=[binding_identity(key) for key in summary["possible_global_reads"]],
                                          global_writes=[binding_identity(key) for key in summary["possible_global_writes"]],
                                          recursion=recursive_relation(function.name, call_graph),
                                          complete=flow.complete and summary["complete"] and state_complete and not truncated))
    status = admission.status if summaries_complete and all(row.complete for row in functions) else "ANALYSIS_LIMITED"
    return ProgramEvidence(source=identity, analysis=analysis_identity(revision, "program-v1"), status=status,
                           nodes=nodes, bindings=list(bindings.values()), functions=functions,
                           limitations=["Dependencies are conservative may facts.",
                                        "Array-cell aliases and unsupported call effects are conservative."])
