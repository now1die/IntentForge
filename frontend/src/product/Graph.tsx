import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowsOut, Minus, Plus, ArrowCounterClockwise } from "@phosphor-icons/react";
import { CopyControl, FocusRegion } from "./WorkspaceControls";
import type { FlowGraph, SourceSpan } from "../types/compiler";

function groupEdges(edges:FlowGraph["edges"], field:"source"|"target") {
  const groups = new Map<number,FlowGraph["edges"]>();
  for (const edge of edges) {
    const id = edge[field];
    const group = groups.get(id);
    if (group) group.push(edge);
    else groups.set(id,[edge]);
  }
  return groups;
}

export function layout(graph: FlowGraph) {
  const levels = new Map<number, number>([[graph.entry, 0]]);
  const queue = [graph.entry];
  const outbound = groupEdges(graph.edges,"source");
  for (const id of queue) {
    for (const edge of outbound.get(id) ?? []) {
      if (edge.target === graph.exit || edge.kind === "back" || levels.has(edge.target)) continue;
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
  const rankHeight = 99;
  const laneWidth = 186;
  const width = Math.max(356, ...[...groups.values()].map(rows => rows.length * laneWidth + 82));
  const height = 82 + Math.max(...groups.keys()) * rankHeight;
  const points = new Map<number, Point>();
  const blockById = new Map(graph.blocks.map(block=>[block.id,block]));
  for (const [level, rows] of groups) {
    rows.forEach((block, index) => points.set(block.id, {
      x: width / 2 + (index - (rows.length - 1) / 2) * laneWidth, y: 41 + level * rankHeight,
    }));
  }
  const inbound = groupEdges(graph.edges,"target");
  const routes = graph.edges.map((edge,index)=>{
    const a=points.get(edge.source)!;
    const b=points.get(edge.target)!;
    const source=blockById.get(edge.source);
    const target=blockById.get(edge.target);
    const back=edge.kind==="back" || b.y<=a.y;
    const long=b.y-a.y>rankHeight;
    const branch=edge.kind==="true" || edge.kind==="false";
    const sourceOffset=branch ? (Math.sign(b.x-a.x) || (edge.kind==="true"?-1:1))*26 : 0;
    const targets=inbound.get(edge.target) ?? [edge];
    const targetOffset=(targets.indexOf(edge)-(targets.length-1)/2)*Math.min(10,90/targets.length);
    const from={x:a.x+sourceOffset,y:a.y+(isCondition(source?.kind) ? 30-Math.abs(sourceOffset)*30/84 : 25)};
    const to={x:b.x+targetOffset,y:b.y-(isCondition(target?.kind) ? 31-Math.abs(targetOffset)*30/84 : 26)};
    const middle=from.y+(to.y-from.y)*.5+(edge.kind==="false"?4:0);
    if (back || long) {
      const side=back || a.x>b.x || (a.x===b.x && edge.kind!=="true") ? 1 : -1;
      const outer=side===1?width-15-(index%3)*9:15+(index%3)*9;
      const outboundY=from.y+10+(index%3)*3;
      const inboundY=to.y-10-(index%3)*3;
      return { path:rounded([from,{x:from.x,y:outboundY},{x:outer,y:outboundY},{x:outer,y:inboundY},{x:to.x,y:inboundY},to]),
        label:{x:back?outer-24:from.x+side*28,y:back?(outboundY+inboundY)/2:outboundY+13} };
    }
    return { path:rounded([from,{x:from.x,y:middle},{x:to.x,y:middle},to]),
      label:{x: branch ? from.x+(to.x-from.x)*.68+(Math.abs(from.x-to.x)<19?22:0) : to.x,y:middle-6} };
  });
  return { points, width, height, routes };
}

type Point = {x:number; y:number};
const isCondition = (kind?: string) => kind==="loop_header" || kind==="branch";

function rounded(points: Point[]) {
  const distinct=points.filter((point,i)=>i===0 || point.x!==points[i-1].x || point.y!==points[i-1].y);
  function shorten(start:Point,end:Point) {
    const length=Math.hypot(end.x-start.x,end.y-start.y);
    const fraction=Math.min(.5,6/length);
    return `${start.x+(end.x-start.x)*fraction} ${start.y+(end.y-start.y)*fraction}`;
  }
  return distinct.map((point,i)=>{
    if (i===0) return `M${point.x} ${point.y}`;
    if (i===distinct.length-1) return `L${point.x} ${point.y}`;
    return `L${shorten(point,distinct[i-1])}Q${point.x} ${point.y} ${shorten(point,distinct[i+1])}`;
  }).join("");
}

const names: Record<string, string> = { entry: "Entry", exit: "Exit", loop_header: "Loop condition", loop_latch: "Loop update",
  branch: "Conditional", return: "Return", statement: "Statement", break: "Break", continue: "Continue" };
export const initialGraphView = { x: 0, y: 0, zoom: 1 };

export type GraphView = typeof initialGraphView;
export type GraphState = { selected:number; view:GraphView };

export function FlowDiagram({ graph, code, onLocate, compact = false, state, onState, line, traceBlock, visitedBlocks, visitedEdges }: {
  graph: FlowGraph; code: string; onLocate: (span: SourceSpan) => void; compact?: boolean;
  state?: GraphState; onState?: (state:GraphState)=>void; line?:number; traceBlock?:number; visitedBlocks?:ReadonlySet<number>; visitedEdges?:ReadonlySet<string>;
}) {
  const [local, setLocal] = useState<GraphState>({selected:graph.entry,view:initialGraphView});
  const {selected,view}=state ?? local;
  const update=onState ?? setLocal;
  const setSelection=(id:number)=>update({selected:id,view});
  const setView=(next:GraphView)=>update({selected,view:next});
  const [hover, setHover] = useState<number | null>(null);
  const pan = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);
  const arrow = useId();
  const svg = useRef<SVGSVGElement>(null);
  const { points, width, height, routes } = useMemo(()=>layout(graph),[graph]);
  const block = graph.blocks.find(({id}) => id === selected) ?? graph.blocks[0];
  const focal = hover ?? block.id;
  const front = new Set(graph.edges.filter(e=>e.source===focal).map(e=>e.target));
  const behind = new Set(graph.edges.filter(e=>e.target===focal).map(e=>e.source));
  useEffect(()=>{ setHover(null); },[graph]);
  const incoming = graph.edges.filter(edge => edge.target === block.id);
  const outgoing = graph.edges.filter(edge => edge.source === block.id);
  const locatableBlock = block.kind !== "entry" && block.kind !== "exit";
  const codeLines = code.split("\n");
  const label = (kind: string) => kind === "back" ? "Loop back" : kind.charAt(0).toUpperCase() + kind.slice(1);
  const excerpt = (node: typeof block) => {
    if (node.kind === "entry" || node.kind === "exit") return names[node.kind];
    const { start, end } = node.span;
    const sourceLine = codeLines[start.line - 1] ?? "";
    const line = sourceLine.slice(start.column - 1, start.line === end.line ? end.column - 1 : undefined).trim();
    return line ? line.length > 20 ? line.slice(0, 19) + "…" : line : names[node.kind];
  };
  function zoomBy(delta: number) {
    setView({...view, zoom:Math.max(.5,Math.min(3,view.zoom+delta))});
  }
  function selectRelated(id:number) {
    setSelection(id);
    svg.current?.querySelector<SVGGElement>(`[data-block="${id}"]`)?.focus({preventScroll:true});
  }
  function locate(span:SourceSpan, origin:Element) {
    const dialog=origin.closest<HTMLDialogElement>(".focus-region:modal");
    if (!dialog) { onLocate(span); return; }
    dialog.addEventListener("close",()=>requestAnimationFrame(()=>onLocate(span)),{once:true});
    dialog.close();
  }
  const render = (focusAction?: React.ReactNode) => <div className={`flow-diagram ${compact ? "flow-compact" : ""}`}>
    <div className="flow-canvas">
      {!compact && <div className="graph-tools" role="group" aria-label="Graph controls">
        <button type="button" title="Zoom in" aria-label="Zoom in" onClick={() => zoomBy(.25)}><Plus size={16} /></button>
        <button type="button" title="Zoom out" aria-label="Zoom out" onClick={() => zoomBy(-.25)}><Minus size={16} /></button>
        <button type="button" title="Fit graph" aria-label="Fit graph" onClick={() => setView(initialGraphView)}><ArrowsOut size={16} /></button>
        <button type="button" title="Reset graph" aria-label="Reset graph" onClick={() => update({selected:graph.entry,view:initialGraphView})}><ArrowCounterClockwise size={16} /></button>
        {focusAction}<output aria-label="Graph zoom">{Math.round(view.zoom*100)}%</output>
      </div>}
      <svg ref={svg} role="group" aria-label="Control-flow graph" viewBox={`0 0 ${width} ${height}`} data-zoom={view.zoom} data-pan-x={view.x} tabIndex={compact ? undefined : 0}
        onKeyDown={event=>{
          if (event.currentTarget!==event.target || compact) return;
          const offset={ArrowLeft:[18,0],ArrowRight:[-18,0],ArrowUp:[0,18],ArrowDown:[0,-18]}[event.key];
          if (offset) {event.preventDefault(); setView({...view,x:view.x+offset[0],y:view.y+offset[1]});}
          if (event.key==="+" || event.key==="-") {event.preventDefault(); zoomBy(event.key==="+"?.25:-.25);}
        }}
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
          <path d="M0 0L8 4 0 8Z" fill="#525b68" />
        </marker></defs>
        <g transform={`translate(${view.x + width * (1 - view.zoom) / 2} ${view.y + height * (1 - view.zoom) / 2}) scale(${view.zoom})`}>
          {graph.edges.map((edge, index) => {
            const route = routes[index];
            return <g key={index} className="graph-edge" data-linked={edge.source===focal||edge.target===focal||undefined}
              style={{"--graph-delay":`${Math.min(index,16)*15}ms`} as React.CSSProperties} data-traversed={visitedEdges?.has(`${edge.source}:${edge.target}:${edge.kind}`) || undefined} data-edge={edge.kind} data-from={edge.source} data-to={edge.target}>
              <path d={route.path} pathLength="1" markerEnd={`url(#${arrow})`} />
              {["true", "false", "back"].includes(edge.kind) && <text x={route.label.x} y={route.label.y} textAnchor="middle">{label(edge.kind)}</text>}
            </g>;
          })}
          {graph.blocks.map((node) => {
            const p = points.get(node.id)!;
            const conditional = isCondition(node.kind);
            const relation=front.has(node.id) && behind.has(node.id) ? "both" : front.has(node.id) ? "successor" : behind.has(node.id) ? "predecessor" : undefined;
            const locatable=node.kind!=="entry"&&node.kind!=="exit";
            return <g key={node.id} className="graph-node" style={{"--graph-delay":`${Math.min(node.id,16)*18}ms`} as React.CSSProperties}
              data-relation={relation} data-source={locatable && line===node.span.start.line || undefined}
              data-trace={traceBlock===node.id || undefined} data-visited={visitedBlocks?.has(node.id) || undefined} data-block={node.id} data-kind={node.kind} data-selected={node.id === block.id}
              data-unreachable={!node.reachable || undefined} transform={`translate(${p.x} ${p.y})`}
              role="button" tabIndex={0} aria-pressed={node.id === block.id} aria-label={`Block ${node.id}, ${names[node.kind] ?? node.kind}`}
              onPointerEnter={()=>setHover(node.id)} onPointerLeave={()=>setHover(null)}
              onClick={() => setSelection(node.id)} onDoubleClick={event=>locate(node.span,event.currentTarget)} onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelection(node.id); }
              }}>
              {conditional ? <polygon points="0,-30 84,0 0,30 -84,0" className="graph-conditional" />
                : <rect x="-73" y="-25" width="146" height="50" rx={locatable ? 7 : 17} />}
              <text textAnchor="middle" y={locatable ? -4 : 5} className="graph-block-id">B{node.id} · {node.kind === "loop_header" ? "Loop" : names[node.kind]}</text>
              {node.kind !== "entry" && node.kind !== "exit" && <text textAnchor="middle" y="14">{excerpt(node)}</text>}
            </g>;
          })}
        </g>
      </svg>
      {!compact && <div className="graph-legend" aria-label="Node types">
        <strong>Node type</strong><span><i data-kind="entry"/> Entry/Exit</span><span><i data-kind="statement"/> Statement</span>
        <span><i data-kind="branch"/> Condition</span><span><i data-kind="loop_latch"/> Loop update</span>
        <span><i data-kind="selected"/> Selected</span><span><i data-kind="connected"/> Connected</span><span><i data-kind="back"/> Loop back</span>
      </div>}
    </div>
    {!compact && <aside className="block-detail" aria-label="Selected block">
      <div className="block-detail-head"><h3 key={block.id} className="enter">Block B{block.id}</h3>
        {locatableBlock && <CopyControl label="Copy selected block source" text={code.slice(block.span.start.offset,block.span.end.offset)}/>}</div>
      <dl>
        <dt>Type</dt><dd>{names[block.kind] ?? block.kind}</dd>
        {locatableBlock && <><dt>{block.kind === "branch" || block.kind === "loop_header" ? "Condition" : "Source"}</dt>
          <dd><code title={codeLines[block.span.start.line-1]?.trim()}>{excerpt(block)}</code></dd></>}
        <dt>Predecessors</dt><dd>{incoming.map((edge,i)=><button type="button" key={i} onClick={()=>selectRelated(edge.source)}>B{edge.source}</button>)}{!incoming.length && "—"}</dd>
        <dt>Successors</dt><dd>{outgoing.map((edge,i)=><button type="button" key={i} onClick={()=>selectRelated(edge.target)}>B{edge.target}</button>)}{!outgoing.length && "—"}</dd>
        <dt>Reachable</dt><dd>{block.reachable ? "Yes" : "No"}</dd>
      </dl>
      {outgoing.some(edge=>edge.kind !== "normal") && <><h4>Outgoing edges</h4><ul>{outgoing.map((edge,index)=>
        <li key={index}>{label(edge.kind)} → B{edge.target}</li>)}</ul></>}
      {locatableBlock && <p className="block-source"><button type="button" onClick={event => locate(block.span,event.currentTarget)}>Line {block.span.start.line}</button>
        <small>Columns {block.span.start.column}–{block.span.end.column}{block.span.end.line!==block.span.start.line && ` · through line ${block.span.end.line}`}</small></p>}
    </aside>}
  </div>;
  return compact ? render() : <FocusRegion label="Control-flow graph">{render}</FocusRegion>;
}
