import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowsOut, Minus, Plus, ArrowCounterClockwise } from "@phosphor-icons/react";
import type { FlowGraph, SourceSpan } from "../types/compiler";

export function layout(graph: FlowGraph) {
  const levels = new Map<number, number>([[graph.entry, 0]]);
  const queue = [graph.entry];
  for (const id of queue) {
    for (const edge of graph.edges) {
      if (edge.source !== id || edge.target === graph.exit || edge.kind === "back" || levels.has(edge.target)) continue;
      levels.set(edge.target, levels.get(id)! + 1);
      queue.push(edge.target);
    }
  }
  const last = Math.max(...levels.values());
  levels.set(graph.exit, last + 1);
  const groups = new Map<number, FlowGraph["blocks"]>();
  for (const block of graph.blocks) {
    const level = levels.get(block.id) ?? last + 2;
    const group = groups.get(level) ?? [];
    group.push(block);
    groups.set(level, group);
  }
  const width = Math.max(350, ...[...groups.values()].map((rows) => rows.length * 177 + 60));
  const height = 70 + Math.max(...groups.keys()) * 80;
  const points = new Map<number, { x: number; y: number }>();
  for (const [level, rows] of groups) {
    rows.forEach((block, index) => points.set(block.id, {
      x: width / 2 + (index - (rows.length - 1) / 2) * 177, y: 35 + level * 80,
    }));
  }
  return { points, width, height };
}

const names: Record<string, string> = { entry: "Entry", exit: "Exit", loop_header: "Loop condition", loop_latch: "Loop update",
  branch: "Conditional", return: "Return", statement: "Statement", break: "Break", continue: "Continue" };
export const initialGraphView = { x: 0, y: 0, zoom: 1 };

export type GraphView = typeof initialGraphView;
export type GraphState = { selected:number; view:GraphView };

export function FlowDiagram({ graph, code, onLocate, compact = false, state, onState, line, traceLine }: {
  graph: FlowGraph; code: string; onLocate: (span: SourceSpan) => void; compact?: boolean;
  state?: GraphState; onState?: (state:GraphState)=>void; line?:number; traceLine?:number;
}) {
  const [local, setLocal] = useState<GraphState>({selected:graph.entry,view:initialGraphView});
  const {selected,view}=state ?? local;
  const update=onState ?? setLocal;
  const setSelection=(id:number)=>update({selected:id,view});
  const setView=(next:GraphView)=>update({selected,view:next});
  const [hover, setHover] = useState<number | null>(null);
  const pan = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);
  const arrow = useId();
  const { points, width, height } = useMemo(()=>layout(graph),[graph]);
  const block = graph.blocks.find(({id}) => id === selected) ?? graph.blocks[0];
  const focal = hover ?? block.id;
  const front = new Set(graph.edges.filter(e=>e.source===focal).map(e=>e.target));
  const behind = new Set(graph.edges.filter(e=>e.target===focal).map(e=>e.source));
  useEffect(()=>{ setHover(null); },[graph]);
  const adjacent = graph.edges.filter(e => e.source === block.id || e.target === block.id);
  const codeLines = code.split("\n");
  const label = (kind: string) => kind === "back" ? "Loop back" : kind.charAt(0).toUpperCase() + kind.slice(1);
  const excerpt = (node: typeof block) => {
    if (node.kind === "entry" || node.kind === "exit") return names[node.kind];
    const line = codeLines[node.span.start.line - 1]?.trim();
    return line ? line.length > 20 ? line.slice(0, 19) + "…" : line : names[node.kind];
  };
  function zoomBy(delta: number) {
    setView({...view, zoom:Math.max(.5,Math.min(3,view.zoom+delta))});
  }
  return <div className={`flow-diagram ${compact ? "flow-compact" : ""}`}>
    <div className="flow-canvas">
      {!compact && <div className="graph-tools" role="group" aria-label="Graph controls">
        <button type="button" aria-label="Zoom in" onClick={() => zoomBy(.25)}><Plus size={16} /></button>
        <button type="button" aria-label="Zoom out" onClick={() => zoomBy(-.25)}><Minus size={16} /></button>
        <button type="button" aria-label="Fit graph" onClick={() => setView(initialGraphView)}><ArrowsOut size={16} /></button>
        <button type="button" aria-label="Reset graph" onClick={() => update({selected:graph.entry,view:initialGraphView})}><ArrowCounterClockwise size={16} /></button>
      </div>}
      <svg role="group" aria-label="Control-flow graph" viewBox={`0 0 ${width} ${height}`} data-zoom={view.zoom} data-pan-x={view.x}
        onPointerDown={(e) => {
          if (compact || (e.target as Element).closest("[data-block]")) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          pan.current={ x:e.clientX, y:e.clientY, startX:view.x, startY:view.y };
        }} onPointerMove={(e) => {
          const dragging=pan.current;
          if (!dragging) return;
          const bounds = e.currentTarget.getBoundingClientRect();
          const scale = Math.max(width / bounds.width, height / bounds.height);
          setView({...view, x:dragging.startX + (e.clientX - dragging.x) * scale, y:dragging.startY + (e.clientY - dragging.y) * scale});
        }} onPointerUp={() => {pan.current=null;}} onPointerCancel={() => {pan.current=null;}}>
        <defs><marker id={arrow} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0 0L8 4 0 8Z" fill="var(--brand-primary)" />
        </marker></defs>
        <g transform={`translate(${view.x + width * (1 - view.zoom) / 2} ${view.y + height * (1 - view.zoom) / 2}) scale(${view.zoom})`}>
          {graph.edges.map((edge, index) => {
            const a = points.get(edge.source)!;
            const b = points.get(edge.target)!;
            const back = edge.kind === "back" || b.y <= a.y;
            const bypass = !back && b.y - a.y > 80;
            const outer = back || a.x > width / 2 ? width - 10 - (index % 3) * 6 : 10 + (index % 3) * 6;
            const middle = (a.y + b.y) / 2;
            const fromY = a.y + 26;
            const toY = b.y - 28;
            // Skip-level exits and loop-backs travel beside the lanes so a
            // connector cannot appear to pass through an unrelated block.
            const d = back ? `M${a.x} ${fromY}V${fromY + 12}H${outer}V${toY - 12}H${b.x + 18}V${toY}`
              : bypass ? `M${a.x} ${fromY}V${fromY + 11}H${outer}V${toY - 11}H${b.x}V${toY}`
              : `M${a.x} ${fromY}V${middle}H${b.x}V${toY}`;
            return <g key={index} className="graph-edge" data-linked={edge.source===focal||edge.target===focal||undefined}
              style={{"--graph-delay":`${Math.min(index,16)*15}ms`} as React.CSSProperties} data-edge={edge.kind} data-from={edge.source} data-to={edge.target}>
              <path d={d} pathLength="1" markerEnd={`url(#${arrow})`} />
              {["true", "false", "back"].includes(edge.kind) && <text x={back ? outer - 3 : b.x + 8}
                y={back ? b.y + 17 : toY - 6} textAnchor={back ? "end" : "start"}>{label(edge.kind)}</text>}
            </g>;
          })}
          {graph.blocks.map((node) => {
            const p = points.get(node.id)!;
            const conditional = ["loop_header", "branch"].includes(node.kind);
            const relation=front.has(node.id) && behind.has(node.id) ? "both" : front.has(node.id) ? "successor" : behind.has(node.id) ? "predecessor" : undefined;
            const locatable=node.kind!=="entry"&&node.kind!=="exit";
            return <g key={node.id} className="graph-node" style={{"--graph-delay":`${Math.min(node.id,16)*18}ms`} as React.CSSProperties}
              data-relation={relation} data-source={locatable && line===node.span.start.line || undefined}
              data-trace={locatable && traceLine===node.span.start.line || undefined} data-block={node.id} data-kind={node.kind} data-selected={node.id === block.id}
              data-unreachable={!node.reachable || undefined} transform={`translate(${p.x} ${p.y})`}
              role="button" tabIndex={0} aria-pressed={node.id === block.id} aria-label={`Block ${node.id}, ${names[node.kind] ?? node.kind}`}
              onPointerEnter={()=>setHover(node.id)} onPointerLeave={()=>setHover(null)}
              onClick={() => setSelection(node.id)} onDoubleClick={()=>onLocate(node.span)} onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelection(node.id); }
              }}>
              {conditional ? <polygon points="0,-26 76,0 0,26 -76,0" className="graph-conditional" />
                : <rect x="-73" y="-25" width="146" height="50" rx="13" />}
              <text textAnchor="middle" y="-4" className="graph-block-id">B{node.id} · {node.kind === "loop_header" ? "Loop" : names[node.kind]}</text>
              {node.kind !== "entry" && node.kind !== "exit" && <text textAnchor="middle" y="14">{excerpt(node)}</text>}
            </g>;
          })}
        </g>
      </svg>
      {!compact && <p className="graph-legend"><span>■ Selected</span><span>◌ Connected</span><span>↶ Loop back</span></p>}
    </div>
    {!compact && <aside className="block-detail" aria-label="Selected block">
      <h3>Block B{block.id}</h3>
      <dl><dt>Type</dt><dd>{names[block.kind]}</dd><dt>Reachable</dt><dd>{block.reachable ? "Yes" : "No"}</dd>
        <dt>Location</dt><dd><button type="button" onClick={() => onLocate(block.span)}>Line {block.span.start.line}</button></dd></dl>
      <h4>Connections</h4>
      <ul>{adjacent.map((edge, index) => <li key={index}>B{edge.source} → B{edge.target} · {label(edge.kind)}</li>)}</ul>
    </aside>}
  </div>;
}
