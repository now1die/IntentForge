"""Records actual interpreter transitions and state deltas for the original run."""
from dataclasses import dataclass

from analysis_evidence.control_flow import FlowLimit, build_graph
from analysis_evidence.identity import SourceIdentity, binding_identity, block_identity, edge_identity, node_identity
from analysis_evidence.intelligence_contract import PlaybackEvent, PlaybackTrace, RuntimeChange, RuntimeFrame
from compiler.ast_nodes import Parameter

MAX_EVENTS = 150
MAX_BYTES = 32_000


@dataclass
class Frame:
    snapshot: RuntimeFrame
    ordinal: int
    block: int | None = None
    branch: str | None = None


class Playback:
    def __init__(self, context, mapper, revision):
        self.mapper = mapper
        self.source = SourceIdentity(language="mini-c", file="main.mc", revision=revision)
        self.nodes = {id(row.node): row.node_id for row in context.nodes}
        self.bindings = {
            (symbol.name, symbol.declaration_span.start.offset): (binding_identity(symbol.id), symbol.type.display())
            for scope in context.scopes for symbol in scope.symbols.values()
        }
        self.graphs = {}
        for function in context.parsed.ast.functions:
            try:
                graph = build_graph(function)
            except (FlowLimit, RecursionError):
                continue
            names = {(row.kind, id(row.syntax)): row.id for row in graph.blocks}
            self.graphs[self.nodes[id(function)]] = (graph, names, graph.outgoing())
        self.events = []
        self.remaining = MAX_BYTES
        self.truncated = False

    def add(self, run, kind, node, *, block=None, edge=None, changes=(), outcome=None, detail=None):
        if self.truncated:
            return
        frame = run.recorded_frames[-1].snapshot if run.recorded_frames else None
        span = self.mapper.span(node.span) if node is not None else None
        ordinal = self.nodes.get(id(node))
        row = PlaybackEvent(sequence=len(self.events), vector=run.vector, step=run.steps, kind=kind,
                            mapping="exact" if block or edge else "source" if span else "none",
                            span=span, node=node_identity(ordinal) if ordinal is not None else None,
                            block=block, edge=edge, frame=frame, changes=changes, outcome=outcome, detail=detail)
        size = len(row.model_dump_json().encode("utf-8")) + 2
        if len(self.events) >= MAX_EVENTS or self.remaining < size:
            self.truncated = True
            return
        self.remaining -= size
        self.events.append(row)

    def transition(self, run, kind, node):
        if self.truncated or not run.recorded_frames:
            return
        frame = run.recorded_frames[-1]
        model = self.graphs.get(frame.ordinal)
        target = model[1].get((kind, id(node))) if model is not None else None
        if target is None:
            frame.block = frame.branch = None
            self.add(run, "block", node)
            return
        graph, _, outgoing = model
        block = block_identity(frame.ordinal, target)
        if frame.block is not None:
            valid = [edge for edge in outgoing[frame.block] if edge.target == target and
                     (edge.kind not in ("true", "false") or edge.kind == frame.branch)]
            if len(valid) == 1:
                transfer = valid[0]
                self.add(run, "edge", node, block=block,
                         edge=edge_identity(frame.ordinal, transfer.source, target, transfer.kind))
        frame.block, frame.branch = target, None
        self.add(run, "block", graph.blocks[target].expression or node, block=block)

    def branch(self, run, node, outcome):
        frame = run.recorded_frames[-1]
        frame.branch = "true" if outcome else "false"
        block = block_identity(frame.ordinal, frame.block) if frame.block is not None else None
        self.add(run, "expression", node, block=block, outcome=outcome, detail="Branch condition")

    def enter(self, run, function, arguments, site):
        parent = run.recorded_frames[-1].snapshot.id if run.recorded_frames else None
        frame = RuntimeFrame(id=f"{run.vector}:frame:{run.frame_counter}", parent=parent,
                             function=function.name, arguments=tuple(arguments))
        run.frame_counter += 1
        run.recorded_frames.append(Frame(frame, self.nodes[id(function)]))
        self.add(run, "enter", site)
        self.transition(run, "entry", function)

    def register(self, run, node, scope, value, *, length=None, default=None):
        if self.truncated:
            return
        binding, type_name = self.bindings[(node.name, node.span.start.offset)]
        frame = run.recorded_frames[-1].snapshot.id if scope is not run.globals and run.recorded_frames else None
        change = RuntimeChange(operation="declare", instance=f"{run.vector}:value:{run.value_counter}",
                               binding=binding, frame=frame, name=node.name, type_name=type_name,
                               storage="parameter" if isinstance(node, Parameter) else "global" if frame is None else "local",
                               length=length, value=value if length is None else default)
        run.value_counter += 1
        run.bindings[(id(scope.values), node.name)] = change
        if length is not None:
            run.arrays[id(value)] = change
        self.add(run, "state", node, changes=(change,))

    def observe(self, run, operation, node, location, value):
        if self.truncated:
            return
        storage, key = location
        original = run.arrays.get(id(storage)) if type(storage) is list else run.bindings.get((id(storage), key))
        if original is not None:
            change = original.model_copy(update={"operation": operation, "value": value,
                                                 "index": key if type(storage) is list else None})
            self.add(run, "state", node, changes=(change,))

    def release(self, run, scope):
        changes = []
        for name, value in scope.values.items():
            entry = run.bindings.pop((id(scope.values), name), None)
            if entry is not None:
                changes.append(entry.model_copy(update={"operation": "remove", "value": None}))
            if type(value) is list:
                run.arrays.pop(id(value), None)
        for index in range(0, len(changes), 20):
            self.add(run, "state", None, changes=tuple(changes[index:index + 20]))

    def report(self):
        return PlaybackTrace(source=self.source, events=tuple(self.events), truncated=self.truncated)
