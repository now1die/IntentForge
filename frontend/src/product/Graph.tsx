import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowsOut, Minus, Plus, ArrowCounterClockwise } from "@phosphor-icons/react";
import { useReducedMotion } from "./motion";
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

export function layout(graph: FlowGraph, horizontal=false) {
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
  if (!horizontal) return { points,width,height,routes };
  const transposed = new Map([...points].map(([key,p])=>[key,{x:p.y*1.85+40,y:p.x}]));
  const newRoutes=graph.edges.map((edge,index)=>{
    const a=transposed.get(edge.source)!, b=transposed.get(edge.target)!;
    const back=edge.kind==="back" || b.x<=a.x;
    const long=b.x-a.x>rankHeight*1.85+1;
    const branch=edge.kind==="true" || edge.kind==="false";
    const sourceOffset=edge.kind==="true" ? -12 : edge.kind==="false" ? 12 : 0;
    const targets=inbound.get(edge.target) ?? [edge];
    const targetOffset=(targets.indexOf(edge)-(targets.length-1)/2)*Math.min(8,42/targets.length);
    const side=(id:number,offset:number)=>isCondition(blockById.get(id)?.kind) ? 84-Math.abs(offset)*84/30 : 73;
    const from={x:a.x+side(edge.source,sourceOffset)+1,y:a.y+sourceOffset};
    const to={x:b.x-side(edge.target,targetOffset)-3,y:b.y+targetOffset};
    const middle=(from.x+to.x)/2;
    if (back || long) {
      const offset=(index%3)*7;
      const lower=!back && (edge.kind==="false" || (a.y+b.y)/2>width/2);
      const lane=lower ? width-18-offset : 18+offset;
      const start=from.x+7+(index%3)*2;
      const end=to.x-7-(index%3)*2;
      return {path:rounded([from,{x:start,y:from.y},{x:start,y:lane},{x:end,y:lane},{x:end,y:to.y},to]),
        label:{x:(start+end)/2,y:lane+(lower?13:-5)}};
    }
    return {path:rounded([from,{x:middle,y:from.y},{x:middle,y:to.y},to]),
      label:{x:branch ? from.x+17 : middle,y:from.y+(edge.kind==="false"?13:-6)}};
  });
  return {points:transposed,width:height*1.85+60,height:width,routes:newRoutes};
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

const names: Record<string, string> = { group:"Collapsed loop", entry: "Entry", exit: "Exit", loop_header: "Loop condition", loop_latch: "Loop update",
  branch: "Conditional", return: "Return", statement: "Statement", break: "Break", continue: "Continue" };
export const initialGraphView = { x: 0, y: 0, zoom: 1 };

export type GraphView = typeof initialGraphView;
export type GraphState = { selected:number; view:GraphView };

function loopRegion(graph:FlowGraph, header:number) {
  const incoming=groupEdges(graph.edges,"target");
  const region=new Set([header]);
  const pending=(incoming.get(header) ?? []).filter(edge=>edge.kind==="back").map(edge=>edge.source);
  for (const site of pending) {
    if (region.has(site)) continue;
    region.add(site);
    for (const predecessor of incoming.get(site) ?? []) pending.push(predecessor.source);
  }
  return region;
}

function collapsedGraph(graph:FlowGraph, header:number, members:Set<number>):FlowGraph {
  const key = (id:number) => members.has(id) ? header : id;
  const edges=graph.edges.flatMap(row=>{
    const source=key(row.source),target=key(row.target);
    return source===target && members.has(row.source) && members.has(row.target) ? [] : [{...row,source,target}];
  });
  const unique=new Map(edges.map(row=>[`${row.source}:${row.target}:${row.kind}`,row]));
  return {...graph,blocks:graph.blocks.filter(row=>key(row.id)===row.id).map(row=>row.id===header?{...row,kind:"group"}:row),
    edges:[...unique.values()]};
}

export function FlowDiagram({ graph:original, code, onLocate, compact = false, state, onState, line, traceBlock, visitedBlocks, visitedEdges }: {
  graph: FlowGraph; code: string; onLocate: (span: SourceSpan) => void; compact?: boolean;
  state?: GraphState; onState?: (state:GraphState)=>void; line?:number; traceBlock?:number; visitedBlocks?:ReadonlySet<number>; visitedEdges?:ReadonlySet<string>;
}) {
  const [query,setQuery] = useState("");
  const [kind,setKind] = useState("");
  const [horizontal,setHorizontal] = useState(false);
  const [minimap,setMinimap] = useState(true);
  const [collapsed,setCollapsed] = useState<number|null>(null);
  const [exportScope,setExportScope] = useState<"graph"|"viewport">("graph");
  const [exportError,setExportError] = useState("");
  const members = useMemo(()=>collapsed==null ? new Set<number>() : loopRegion(original,collapsed),[original,collapsed]);
  const graph = useMemo(()=>collapsed==null ? original : collapsedGraph(original,collapsed,members),[original,collapsed,members]);
  const [local, setLocal] = useState<GraphState>({selected:graph.entry,view:initialGraphView});
  const {selected,view}=state ?? local;
  const fitAnimation=useRef<Animation|null>(null);
  const reduced=useReducedMotion();
  useEffect(()=>{
    const pause=()=>{if (document.hidden) fitAnimation.current?.cancel();};
    document.addEventListener("visibilitychange",pause);
    if (reduced) fitAnimation.current?.cancel();
    return ()=>{
      document.removeEventListener("visibilitychange",pause);
      fitAnimation.current?.cancel();
    };
  },[reduced]);
  const update=(next:GraphState)=>{
    fitAnimation.current?.cancel();
    (onState ?? setLocal)(next);
  };
  const setSelection=(id:number)=>update({selected:id,view});
  const setView=(next:GraphView)=>update({selected,view:next});
  const [hover, setHover] = useState<number | null>(null);
  const pan = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);
  const arrow = useId();
  const svg = useRef<SVGSVGElement>(null);
  const { points, width, height, routes } = useMemo(()=>layout(graph,horizontal),[graph,horizontal]);
  const block = graph.blocks.find(({id}) => id === selected) ?? graph.blocks[0];
  const focal = hover ?? block.id;
  const front = new Set(graph.edges.filter(e=>e.source===focal).map(e=>e.target));
  const behind = new Set(graph.edges.filter(e=>e.target===focal).map(e=>e.source));
  useEffect(()=>{ setHover(null); },[graph]);
  const incoming = graph.edges.filter(edge => edge.target === block.id);
  const outgoing = graph.edges.filter(edge => edge.source === block.id);
  const normalized=query.trim().toLowerCase();
  const matches=graph.blocks.filter(row=>(!kind || row.kind===kind) && (!normalized ||
    `b${row.id} ${names[row.kind] ?? row.kind} ${row.kind==="entry" || row.kind==="exit" ? "" :
      code.slice(row.span.start.offset,row.span.end.offset)}`.toLowerCase().includes(normalized)));
  const matchedIds = new Set(matches.map(row=>row.id));
  const selectionPoint = points.get(block.id);
  const transformX = view.x + width*(1-view.zoom)/2;
  const transformY = view.y + height*(1-view.zoom)/2;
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
  function fitGraph() {
    const group=svg.current?.querySelector<SVGGElement>("[data-graph-transform]");
    const transform=group && getComputedStyle(group).transform;
    setView(initialGraphView);
    if (!group?.animate || reduced || document.hidden || !transform || transform==="none" || view===initialGraphView) return;
    const tokens=getComputedStyle(group);
    fitAnimation.current=group.animate([{transform},{transform:"none"}],{
      duration:Number.parseFloat(tokens.getPropertyValue("--motion-page")),
      easing:tokens.getPropertyValue("--ease-out").trim(),
    });
  }
  function zoomBy(delta: number) {
    setView({...view, zoom:Math.max(.5,Math.min(3,view.zoom+delta))});
  }
  function selectRelated(id:number) {
    setSelection(id);
    svg.current?.querySelector<SVGGElement>(`[data-block="${id}"]`)?.focus({preventScroll:true});
  }
  function center(p:Point, zoom=view.zoom) {
    setView({zoom,x:(width/2-p.x)*zoom,y:(height/2-p.y)*zoom});
  }
  function searchResult() {
    if (!matches.length) return;
    const index=matches.findIndex(row=>row.id===block.id);
    const node=matches[(index+1)%matches.length];
    const point=points.get(node.id)!;
    const zoom=Math.max(1.25,view.zoom);
    update({selected:node.id,view:{zoom,x:(width/2-point.x)*zoom,y:(height/2-point.y)*zoom}});
  }
  function minimapMove(event:React.PointerEvent<SVGSVGElement>) {
    const rect=event.currentTarget.getBoundingClientRect();
    center({x:(event.clientX-rect.left)*width/rect.width,y:(event.clientY-rect.top)*height/rect.height},Math.max(view.zoom,1.25));
  }
  async function exportImage(origin:HTMLElement,format:"svg"|"png") {
    setExportError("");
    const graph = origin.closest(".flow-canvas")?.querySelector<SVGSVGElement>("svg[data-cfg]");
    if (!graph) return;
    try { await (await import("./graphExport")).exportGraph(graph,format,exportScope); }
    catch { setExportError("The browser could not export this visualization."); }
  }
  function locate(span:SourceSpan, origin:Element) {
    const dialog=origin.closest<HTMLDialogElement>(".focus-region:modal");
    if (!dialog) { onLocate(span); return; }
    dialog.addEventListener("close",()=>requestAnimationFrame(()=>onLocate(span)),{once:true});
    dialog.close();
  }
  const render = (focusAction?: React.ReactNode) => <div className={`flow-diagram ${compact ? "flow-compact" : ""}`} data-orientation={horizontal?"horizontal":"vertical"}>
    <div className="flow-canvas">
      {!compact && <div className="graph-explorer action-row">
        <label>Find node <input type="search" value={query} onChange={event=>setQuery(event.target.value)} onKeyDown={event=>{
          if (event.key==="Enter"){event.preventDefault();searchResult();}
        }}/></label>
        <button type="button" onClick={searchResult} disabled={!matches.length}>Next match</button>
        {(normalized || kind) && <output>{matches.length} matches</output>}
        <label>Node type <select value={kind} onChange={event=>setKind(event.target.value)}>
          <option value="">All nodes</option>{[...new Set(graph.blocks.map(row=>row.kind))].map(value=>
            <option value={value} key={value}>{names[value] ?? value}</option>)}</select></label>
        <label>Layout <select value={horizontal?"horizontal":"vertical"} onChange={event=>{
          setHorizontal(event.target.value==="horizontal");setView(initialGraphView);
        }}><option value="vertical">Top to bottom</option><option value="horizontal">Left to right</option></select></label>
        {original.blocks.some(row=>row.kind==="loop_header") && <label>Loop region <select value={collapsed ?? ""} onChange={event=>{
          const value=event.target.value;
          setCollapsed(value==="" ? null : Number(value));
        }}>
          <option value="">Expanded</option>{original.blocks.filter(row=>row.kind==="loop_header").map(row=>
            <option value={row.id} key={row.id}>Collapse loop B{row.id}</option>)}</select></label>}
        {graph.blocks.length>=8 && <button type="button" aria-pressed={minimap} onClick={()=>setMinimap(!minimap)}>Minimap</button>}
        <label>Export scope <select value={exportScope} onChange={event=>setExportScope(event.target.value as typeof exportScope)}>
          <option value="graph">Complete layout</option><option value="viewport">Current viewport</option></select></label>
        <button type="button" onClick={event=>void exportImage(event.currentTarget,"svg")}>Export SVG</button>
        <button type="button" onClick={event=>void exportImage(event.currentTarget,"png")}>Export PNG</button>
        {exportError && <p role="alert">{exportError}</p>}
      </div>}
      {!compact && <div className="graph-tools" role="group" aria-label="Graph controls">
        <button type="button" title="Zoom in" aria-label="Zoom in" onClick={() => zoomBy(.25)}><Plus size={16} /></button>
        <button type="button" title="Zoom out" aria-label="Zoom out" onClick={() => zoomBy(-.25)}><Minus size={16} /></button>
        <button type="button" title="Fit graph" aria-label="Fit graph" onClick={fitGraph}><ArrowsOut size={16} /></button>
        <button type="button" title="Reset graph" aria-label="Reset graph" onClick={() => update({selected:graph.entry,view:initialGraphView})}><ArrowCounterClockwise size={16} /></button>
        {focusAction}<output aria-label="Graph zoom">{Math.round(view.zoom*100)}%</output>
      </div>}
      <svg ref={svg} data-cfg role="group" aria-label="Control-flow graph" viewBox={`0 0 ${width} ${height}`} data-zoom={view.zoom} data-pan-x={view.x} tabIndex={compact ? undefined : 0}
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
        <g data-graph-transform key={horizontal?"horizontal":"vertical"} transform={`translate(${transformX} ${transformY}) scale(${view.zoom})`}>
          {graph.edges.map((edge, index) => {
            const route = routes[index];
            return <g key={index} className="graph-edge" data-linked={edge.source===focal||edge.target===focal||undefined}
              style={{"--graph-delay":`${Math.min(index,16)*15}ms`} as React.CSSProperties} data-traversed={collapsed==null && visitedEdges?.has(`${edge.source}:${edge.target}:${edge.kind}`) || undefined} data-edge={edge.kind} data-from={edge.source} data-to={edge.target}>
              <path d={route.path} pathLength="1" markerEnd={`url(#${arrow})`} />
              {["true", "false", "back"].includes(edge.kind) && <text x={route.label.x} y={route.label.y} textAnchor="middle">{label(edge.kind)}</text>}
            </g>;
          })}
          {graph.blocks.map((node) => {
            const p = points.get(node.id)!;
            const conditional = isCondition(node.kind);
            const relation=front.has(node.id) && behind.has(node.id) ? "both" : front.has(node.id) ? "successor" : behind.has(node.id) ? "predecessor" : undefined;
            const locatable=node.kind!=="entry"&&node.kind!=="exit";
            const visibleLabel=`B${node.id} · ${node.kind==="loop_header"?"Loop":names[node.kind] ?? node.kind}`;
            const sourceLabel=locatable ? excerpt(node) : "";
            return <g key={node.id} className="graph-node" style={{"--graph-delay":`${Math.min(node.id,16)*18}ms`} as React.CSSProperties}
              data-relation={relation} data-source={locatable && line===node.span.start.line || undefined}
              data-trace={collapsed==null && traceBlock===node.id || undefined}
              data-visited={collapsed==null && visitedBlocks?.has(node.id) || undefined}
              data-filtered={!matchedIds.has(node.id) || undefined} data-block={node.id} data-kind={node.kind} data-selected={node.id === block.id}
              data-unreachable={!node.reachable || undefined} transform={`translate(${p.x} ${p.y})`}
              role="button" tabIndex={0} aria-pressed={node.id === block.id} aria-label={`${visibleLabel} ${sourceLabel}, Block ${node.id}, ${names[node.kind] ?? node.kind}`}
              onPointerEnter={()=>setHover(node.id)} onPointerLeave={()=>setHover(null)}
              onClick={() => setSelection(node.id)} onDoubleClick={event=>locate(node.span,event.currentTarget)} onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelection(node.id); }
                if (event.key==="ArrowLeft" || event.key==="ArrowRight") {
                  const edge=graph.edges.find(row=>event.key==="ArrowLeft"?row.target===node.id:row.source===node.id);
                  if (edge){event.preventDefault();selectRelated(event.key==="ArrowLeft"?edge.source:edge.target);}
                }
              }}>
              {conditional ? <polygon points="0,-30 84,0 0,30 -84,0" className="graph-conditional" />
                : <rect x="-73" y="-25" width="146" height="50" rx={locatable ? 7 : 17} />}
              <text textAnchor="middle">
                <tspan x="0" y={locatable ? -4 : 5} className="graph-block-id">{locatable ? visibleLabel+" " : visibleLabel}</tspan>
                {locatable && <tspan x="0" y="14">{sourceLabel}</tspan>}
              </text>
            </g>;
          })}
        </g>
      </svg>
      {!compact && minimap && graph.blocks.length>=8 && <div className="graph-minimap">
        <span>Graph overview · {horizontal?"horizontal":"vertical"}</span>
        <svg role="img" aria-label="Graph minimap" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none"
          onPointerDown={event=>{event.currentTarget.setPointerCapture(event.pointerId);minimapMove(event);}}
          onPointerMove={event=>{if (event.currentTarget.hasPointerCapture(event.pointerId)) minimapMove(event);}}>
          {graph.edges.map((_,index)=><path key={index} d={routes[index].path}/>)}
          {graph.blocks.map(row=>{const p=points.get(row.id)!;return <rect key={row.id} x={p.x-17} y={p.y-13}
            width="34" height="26" data-selected={row.id===block.id}/>;})}
          <rect className="graph-viewport" x={-transformX/view.zoom} y={-transformY/view.zoom}
            width={width/view.zoom} height={height/view.zoom}/>
        </svg>
        <button type="button" disabled={!selectionPoint} onClick={()=>selectionPoint&&center(selectionPoint,1.5)}>Center selected</button>
      </div>}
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
        {block.kind==="group" && <><dt>Collapsed blocks</dt><dd>{members.size} · external transfers preserved</dd></>}
      </dl>
      {outgoing.some(edge=>edge.kind !== "normal") && <><h4>Outgoing edges</h4><ul>{outgoing.map((edge,index)=>
        <li key={index}>{label(edge.kind)} → B{edge.target}</li>)}</ul></>}
      {locatableBlock && <p className="block-source"><button type="button" onClick={event => locate(block.span,event.currentTarget)}>Line {block.span.start.line}</button>
        <small>Columns {block.span.start.column}–{block.span.end.column}{block.span.end.line!==block.span.start.line && ` · through line ${block.span.end.line}`}</small></p>}
    </aside>}
  </div>;
  return compact ? render() : <FocusRegion label="Control-flow graph">{render}</FocusRegion>;
}
