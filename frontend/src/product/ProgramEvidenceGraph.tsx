import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { SourceSpan } from "../types/compiler";
import { editorSpan, type EvidenceSpan, type ProgramEvidence, type ProgramFunction } from "../types/intelligence";

import { exportGraph } from "./graphExport";

const graphNames = {ast:"Syntax hierarchy",dependency:"Dependency graph",calls:"Call and argument graph"};

type Item = {id:string;label:string;lane:number;span:EvidenceSpan;kind:string;argumentCount?:number;callee?:string};
type Link = {source:string;target:string;label:string};

function dependencyComponents(nodes:Item[], links:Link[]) {
  const adjacency=new Map(nodes.map(node=>[node.id,new Set<string>()]));
  const join=(left:string,right:string)=>{
    adjacency.get(left)?.add(right);
    adjacency.get(right)?.add(left);
  };
  links.forEach(link=>join(link.source,link.target));
  // A block can appear in both lanes. Join its roles for grouping only.
  nodes.filter(node=>node.kind==="definition").forEach(node=>{
    const use="to:"+node.id.slice("from:".length);
    if (adjacency.has(use)) join(node.id,use);
  });
  const visited=new Set<string>();
  const groups:{id:string;members:Set<string>}[]=[];
  for (const node of nodes) {
    if (visited.has(node.id)) continue;
    const members=new Set<string>();
    const pending=[node.id];
    while (pending.length) {
      const id=pending.pop()!;
      if (visited.has(id)) continue;
      visited.add(id);
      members.add(id);
      for (const peer of adjacency.get(id) ?? []) if (!visited.has(peer)) pending.push(peer);
    }
    if (members.size>1) groups.push({id:node.id,members});
  }
  return groups;
}

export function ProgramEvidenceGraph({evidence,fn,mode,onLocate,onSelectFunction}:{evidence:ProgramEvidence;fn?:ProgramFunction;
  mode:"ast"|"dependency"|"calls";onLocate:(span:SourceSpan)=>void;onSelectFunction?:(name:string)=>void}) {
  const [search,setSearch]=useState("");
  const [selected,setSelected]=useState("");
  const [collapsed,setCollapsed]=useState<string[]>([]);
  const [component,setComponent]=useState("");
  const [horizontal,setHorizontal]=useState(true);
  const [scope,setScope]=useState<"graph"|"viewport">("graph");
  const [exportError,setExportError]=useState("");
  const [viewport,setViewport]=useState({x:0,y:0,width:0,height:0});
  const scroll=useRef<HTMLDivElement>(null);
  const svg=useRef<SVGSVGElement>(null);
  const id=useId();
  const name=graphNames[mode];
  const {items,links,total,groups}=useMemo(()=>{
    const nodes:Item[]=[],relations:Link[]=[];
    if (mode==="ast") {
      const depth=new Map<string,number>();
      const hidden=new Set<string>();
      for (const node of evidence.nodes) {
        if (node.parent && (collapsed.includes(node.parent) || hidden.has(node.parent))) {
          hidden.add(node.id);
          continue;
        }
        const level=node.parent ? (depth.get(node.parent) ?? 0)+1 : 0;
        depth.set(node.id,level);
        nodes.push({id:node.id,label:node.kind,lane:Math.min(5,level),span:node.span,kind:"node"});
        if (node.parent) relations.push({source:node.parent,target:node.id,label:"child"});
      }
    } else if (mode==="dependency" && fn) {
      const bindings=new Map(evidence.bindings.map(row=>[row.id,row.name]));
      const definitions=new Set<string>();
      const uses=new Set<string>();
      for (const row of fn.dependencies) {
        definitions.add(row.definition);
        uses.add(row.use);
        relations.push({source:"from:"+row.definition,target:"to:"+row.use,
          label:bindings.get(row.binding) ?? "binding"});
      }
      for (const block of fn.blocks) {
        if (definitions.has(block.id)) nodes.push({
          id:"from:"+block.id,label:`B${block.ordinal} · ${block.kind}`,lane:0,span:block.span,kind:"definition"});
        if (uses.has(block.id)) nodes.push({
          id:"to:"+block.id,label:`B${block.ordinal} · ${block.kind}`,lane:1,span:block.span,kind:"use"});
      }
    } else if (mode==="calls" && fn) {
      nodes.push({id:fn.id,label:fn.name,lane:0,span:fn.span,kind:"function"});
      const functions=new Set(evidence.functions.map(row=>row.name));
      const bindings=new Map(evidence.bindings.map(row=>[row.id,row]));
      for (const key of new Set([...fn.global_reads,...fn.global_writes])) {
        const binding=bindings.get(key);
        if (!binding) continue;
        const id="global:"+key;
        nodes.push({id,label:`Global ${binding.name}`,lane:1,span:binding.declaration,kind:"global"});
        const access=[fn.global_reads.includes(key) ? "read" : "", fn.global_writes.includes(key) ? "write" : ""].filter(Boolean);
        relations.push({source:fn.id,target:id,label:`possible global ${access.join(" and ")}`});
      }
      const shownBindings=new Set<string>();
      const callerReturn=`${fn.id}:return`;
      const returns=fn.blocks.filter(block=>block.reachable && block.kind==="return");
      const returnSpan=returns.length===1 ? returns[0].span : fn.span;
      let showCallerReturn=false;
      for (const [index,site] of fn.call_sites.entries()) {
        const call=`call:${site.span.start.byte_offset}:${index}`;
        const result=`${call}:result`;
        nodes.push({id:call,label:site.target ?? "Unknown call",lane:1,span:site.span,kind:"call",
          callee:site.target && site.target!==fn.name && functions.has(site.target) ? site.target : undefined,
          argumentCount:site.arguments.length});
        relations.push({source:fn.id,target:call,label:site.feeds_return?"may contribute to return":"direct call"});
        if (site.callee_result_inputs!==null || site.feeds_return) {
          nodes.push({id:result,label:`Result of ${site.target ?? "call"}`,lane:3,span:site.span,kind:"return"});
          relations.push({source:call,target:result,label:site.callee_result_inputs===null
            ? "argument dependencies unavailable" : "call result summary"});
        }
        if (site.feeds_return) {
          showCallerReturn=true;
          relations.push({source:result,target:callerReturn,label:"may feed caller return"});
        }
        if (collapsed.includes(call)) continue;
        for (const [position,argument] of site.arguments.entries()) {
          const arg=`${call}:arg:${position}`;
          nodes.push({id:arg,label:`Argument ${position+1} → ${argument.parameter ?? "unknown"}`,
            lane:2,span:argument.span ?? site.span,kind:"argument"});
          relations.push({source:call,target:arg,label:"parameter mapping"});
          if (site.callee_result_inputs?.includes(argument.position)) {
            relations.push({source:arg,target:result,label:"callee return may depend on argument"});
          }
          for (const key of argument.dependencies) {
            const binding=bindings.get(key);
            if (!binding) continue;
            const id=`read:${key}`;
            if (!shownBindings.has(id)) {
              nodes.push({id,label:`Binding ${binding.name}`,lane:3,span:binding.name_span ?? binding.declaration,kind:"binding"});
              shownBindings.add(id);
            }
            relations.push({source:arg,target:id,label:"argument reads binding"});
          }
        }
      }
      if (showCallerReturn) nodes.push({id:callerReturn,label:`Return of ${fn.name}`,lane:4,span:returnSpan,kind:"return"});
    }
    const groups=mode==="dependency" ? dependencyComponents(nodes,relations) : [];
    const hidden=groups.find(group=>group.id===component)?.members;
    const representative=hidden && nodes.find(node=>node.id===component);
    const collapsedId=representative ? `component:${component}` : null;
    const grouped=hidden && representative && collapsedId ? [
      {...representative,id:collapsedId,label:`Dependency group (${hidden.size})`,kind:"component"},
      ...nodes.filter(node=>!hidden.has(node.id)),
    ] : nodes;
    const groupedRelations=hidden && collapsedId ? relations.flatMap(link=>{
      const source=hidden.has(link.source) ? collapsedId : link.source;
      const target=hidden.has(link.target) ? collapsedId : link.target;
      return source===target ? [] : [{...link,source,target}];
    }) : relations;
    const shown=grouped.slice(0,90);
    const visible=new Set(shown.map(row=>row.id));
    return {items:shown,links:groupedRelations.filter(row=>visible.has(row.source)&&visible.has(row.target)).slice(0,160),
      total:grouped.length,groups};
  },[evidence,fn,mode,collapsed,component]);
  useEffect(()=>{
    const frame=scroll.current;
    if (!frame) return;
    const observer=new ResizeObserver(readViewport);
    observer.observe(frame);
    return ()=>observer.disconnect();
  },[items.length,horizontal]);

  function readViewport() {
    const frame=scroll.current;
    if (!frame) return;
    setViewport({
      x:frame.scrollLeft,y:frame.scrollTop,
      width:frame.clientWidth,height:frame.clientHeight,
    });
  }
  if (!items.length) return <p>No bounded graph relationships recorded here.</p>;
  const positions = new Map<string,{x:number;y:number}>();
  const rows=new Map<number,number>();
  for (const item of items) {
    const row=rows.get(item.lane) ?? 0;
    rows.set(item.lane,row+1);
    positions.set(item.id,horizontal
      ? {x:100+item.lane*210,y:36+row*42}
      : {x:100+row*190,y:38+item.lane*86});
  }
  const laneCount=Math.max(...rows.keys())+1;
  const longestLane=Math.max(...rows.values());
  const width=Math.max(260,horizontal ? laneCount*210 : longestLane*190+10);
  const height=Math.max(106,horizontal ? longestLane*42+22 : laneCount*86);
  const currentView={
    ...viewport,width:Math.max(0,Math.min(width-viewport.x,viewport.width)),
    height:Math.max(0,Math.min(height-viewport.y,viewport.height)),
  };
  const found=items.find(row=>row.id===selected);
  const query=search.trim().toLowerCase();
  function selectNode(node:string) {
    const point=positions.get(node);
    const frame=scroll.current;
    if (point && frame) frame.scrollTo(point.x-frame.clientWidth/2,point.y-frame.clientHeight/2);
    setSelected(node);
  }

  async function download(format:"svg"|"png") {
    if (!svg.current) return;
    setExportError("");
    try {
      await exportGraph(svg.current,format,scope,`${name} · arrows show ${mode==="ast"?"child nodes":mode==="dependency"?"definition-to-use relationships":"call and argument relationships"}`,
        `intentforge-${mode}`,currentView);
    } catch {
      setExportError("Could not export the evidence graph.");
    }
  }

  return <section className="program-evidence-graph" aria-label={name}>
    <div className="action-row">
      <label>Find evidence node <input type="search" value={search} onChange={event=>setSearch(event.target.value)}/></label>
      <button type="button" disabled={!query || !items.some(row=>row.label.toLowerCase().includes(query))}
        onClick={()=>{
          const matches=items.filter(row=>row.label.toLowerCase().includes(query));
          selectNode(matches[(matches.findIndex(row=>row.id===selected)+1)%matches.length].id);
        }}>Next evidence match</button>
      <label>Evidence layout <select value={horizontal?"horizontal":"vertical"}
        onChange={event=>setHorizontal(event.target.value==="horizontal")}>
        <option value="horizontal">Left to right</option><option value="vertical">Top to bottom</option>
      </select></label>
      {!!groups.length && <label>Collapse dependency component <select value={component}
        onChange={event=>{setComponent(event.target.value);setSelected(event.target.value ? `component:${event.target.value}` : "");}}>
        <option value="">Show all components</option>
        {groups.map((group,index)=><option key={group.id} value={group.id}>Component {index+1} · {group.members.size} nodes</option>)}
      </select></label>}
    </div>
    <div ref={scroll} className="evidence-graph-scroll" role="region" aria-label={`Scrollable ${name.toLowerCase()}`}
      tabIndex={0} onScroll={readViewport}><svg ref={svg} width={width} height={height}
      className="scoped-graph" viewBox={`0 0 ${width} ${height}`}
      role="group" aria-label="Program evidence graph">
      <defs><marker id={id} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
        <path d="M0 0L8 4 0 8Z" fill="currentColor"/></marker></defs>
      {links.map((row,index)=>{
        const start=positions.get(row.source)!,end=positions.get(row.target)!;
        const startX=start.x+84,endX=end.x-84,midX=(startX+endX)/2;
        const startY=start.y+16,endY=end.y-16,midY=(startY+endY)/2;
        let path=horizontal ? `M${startX} ${start.y} C${midX} ${start.y} ${midX} ${end.y} ${endX} ${end.y}`
          : `M${start.x} ${startY} C${start.x} ${midY} ${end.x} ${midY} ${end.x} ${endY}`;
        if (horizontal && start.x===end.x) {
          const outer=startX+22;
          path=`M${startX} ${start.y} C${outer} ${start.y} ${outer} ${end.y} ${startX} ${end.y}`;
        } else if (!horizontal && start.y===end.y) {
          const outer=startY+25;
          path=`M${start.x} ${startY} C${start.x} ${outer} ${end.x} ${outer} ${end.x} ${startY}`;
        }
        return <path key={index} className="evidence-link" pathLength="1" markerEnd={`url(#${id})`}
          d={path}><title>{row.label}</title></path>;
      })}
      {items.map(row=>{
        const point=positions.get(row.id)!;
        const hidden=collapsed.includes(row.id) ? row.argumentCount : undefined;
        const label=hidden ? `${row.label} · ${hidden} hidden` : row.label;
        return <g className="relationship-node" key={row.id} data-filtered={query && !row.label.toLowerCase().includes(query) || undefined}
          role="button" aria-label={label} aria-pressed={selected===row.id} tabIndex={0}
          transform={`translate(${point.x} ${point.y})`} onClick={()=>setSelected(row.id)}
          onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();setSelected(row.id);}}}>
          <rect x="-84" y="-16" width="168" height="32" rx="7"/>
          <text x="0" y="4" textAnchor="middle">{label.length>24 ? label.slice(0,23)+"…" : label}</text>
        </g>;
      })}
    </svg></div>
    <div className="graph-minimap evidence-minimap">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={`${name} minimap`}
        onClick={event=>{
          const bounds=event.currentTarget.getBoundingClientRect();
          const frame=scroll.current;
          if (frame) frame.scrollTo(
            (event.clientX-bounds.left)*width/bounds.width-frame.clientWidth/2,
            (event.clientY-bounds.top)*height/bounds.height-frame.clientHeight/2,
          );
        }}>
        {items.map(row=>{
          const point=positions.get(row.id)!;
          return <rect key={row.id} x={point.x-84} y={point.y-16} width="168" height="32" data-selected={selected===row.id}/>;
        })}
        <rect className="graph-viewport" x={currentView.x} y={currentView.y}
          width={currentView.width} height={currentView.height}/>
      </svg>
      <div className="action-row">
        <label>Evidence export scope <select value={scope} onChange={event=>setScope(event.target.value==="viewport"?"viewport":"graph")}>
          <option value="graph">Complete layout</option><option value="viewport">Visible viewport</option>
        </select></label>
        <button type="button" disabled={scope==="viewport" && (!currentView.width || !currentView.height)}
          onClick={()=>void download("svg")}>Export evidence SVG</button>
        <button type="button" disabled={scope==="viewport" && (!currentView.width || !currentView.height)}
          onClick={()=>void download("png")}>Export evidence PNG</button>
      </div>
    </div>
    {exportError && <p role="alert">{exportError}</p>}
    {found && <div className="relation-details"><div className="action-row">
      {found.kind==="component" ? <button type="button" onClick={()=>{setComponent("");setSelected("");}}>Expand dependency component</button>
        : <button type="button" onClick={()=>onLocate(editorSpan(found.span))}>Source line {found.span.start.line}</button>}
      {found.callee && onSelectFunction && <button type="button" onClick={()=>onSelectFunction(found.callee!)}>
        Follow call to {found.callee}
      </button>}
      {((mode==="ast" && (collapsed.includes(found.id) || links.some(row=>row.source===found.id))) || Boolean(found.argumentCount)) &&
        <button type="button" aria-expanded={!collapsed.includes(found.id)} onClick={()=>setCollapsed(previous=>previous.includes(found.id)?
          previous.filter(row=>row!==found.id):[...previous,found.id])}>
          {collapsed.includes(found.id) ? "Expand" : "Collapse"} {mode==="ast" ? "subtree" : "arguments"}
        </button>}
      <span>{found.label}</span>
    </div>
      {links.filter(row=>row.source===found.id || row.target===found.id).map((row,index)=>{
        const outgoing=row.source===found.id;
        const neighbor=items.find(item=>item.id===(outgoing ? row.target : row.source))!;
        return <button key={index} type="button" onClick={()=>selectNode(neighbor.id)}>
          {outgoing ? "To" : "From"} {neighbor.label} · {row.label}
        </button>;
      })}
    </div>}
    {items.length<total && <p>Showing {items.length} of {total} graph nodes. The full bounded report remains available in the associated inspector.</p>}
  </section>;
}
