import { useId, useMemo, useState } from "react";
import type { SourceSpan } from "../types/compiler";
import { editorSpan, type EvidenceSpan, type ProgramEvidence, type ProgramFunction } from "../types/intelligence";

type Item = {id:string;label:string;lane:number;span:EvidenceSpan;kind:string};
type Link = {source:string;target:string;label:string};

export function ProgramEvidenceGraph({evidence,fn,mode,onLocate}:{evidence:ProgramEvidence;fn?:ProgramFunction;
  mode:"ast"|"dependency"|"calls";onLocate:(span:SourceSpan)=>void}) {
  const [search,setSearch]=useState("");
  const [selected,setSelected]=useState("");
  const [collapsed,setCollapsed]=useState<string[]>([]);
  const id=useId();
  const {items,links,total}=useMemo(()=>{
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
      for (const block of fn.blocks) {
        if (fn.dependencies.some(row=>row.definition===block.id)) nodes.push({
          id:"from:"+block.id,label:`B${block.ordinal} · ${block.kind}`,lane:0,span:block.span,kind:"definition"});
        if (fn.dependencies.some(row=>row.use===block.id)) nodes.push({
          id:"to:"+block.id,label:`B${block.ordinal} · ${block.kind}`,lane:1,span:block.span,kind:"use"});
      }
      for (const row of fn.dependencies) relations.push({source:"from:"+row.definition,target:"to:"+row.use,
        label:bindings.get(row.binding) ?? "binding"});
    } else if (mode==="calls" && fn) {
      nodes.push({id:fn.id,label:fn.name,lane:0,span:fn.span,kind:"function"});
      for (const [index,site] of fn.call_sites.entries()) {
        const call="call:"+index;
        nodes.push({id:call,label:site.target ?? "Unknown call",lane:1,span:site.span,kind:"call"});
        relations.push({source:fn.id,target:call,label:site.feeds_return?"may contribute to return":"direct call"});
        for (const [position,argument] of site.arguments.entries()) {
          const arg=`${call}:arg:${position}`;
          nodes.push({id:arg,label:`Argument ${position+1} → ${argument.parameter ?? "unknown"}`,
            lane:2,span:site.span,kind:"argument"});
          relations.push({source:call,target:arg,label:"parameter mapping"});
        }
      }
    }
    const shown=nodes.slice(0,90);
    const visible=new Set(shown.map(row=>row.id));
    return {items:shown,links:relations.filter(row=>visible.has(row.source)&&visible.has(row.target)).slice(0,160),total:nodes.length};
  },[evidence,fn,mode,collapsed]);
  if (!items.length) return <p>No bounded graph relationships recorded here.</p>;
  const positions = new Map<string,{x:number;y:number}>();
  const rows=new Map<number,number>();
  for (const item of items) {
    const row=rows.get(item.lane) ?? 0;
    rows.set(item.lane,row+1);
    positions.set(item.id,{x:100+item.lane*210,y:30+row*42});
  }
  const width=Math.max(260,(Math.max(...rows.keys())+1)*210),height=Math.max(106,Math.max(...rows.values())*42+24);
  const found=items.find(row=>row.id===selected);
  const query=search.trim().toLowerCase();
  return <section className="program-evidence-graph" aria-label={mode==="ast"?"Syntax hierarchy":mode==="dependency"?"Dependency graph":"Call and argument graph"}>
    <label>Find evidence node <input type="search" value={search} onChange={event=>setSearch(event.target.value)}/></label>
    <div className="evidence-graph-scroll"><svg width={width} height={height} className="scoped-graph" viewBox={`0 0 ${width} ${height}`}
      role="group" aria-label="Program evidence graph">
      <defs><marker id={id} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
        <path d="M0 0L8 4 0 8Z" fill="currentColor"/></marker></defs>
      {links.map((row,index)=>{
        const start=positions.get(row.source)!,end=positions.get(row.target)!;
        const x=start.x+84,y=end.x-84,mid=(x+y)/2;
        return <path key={index} className="evidence-link" pathLength="1" markerEnd={`url(#${id})`}
          d={`M${x} ${start.y} C${mid} ${start.y} ${mid} ${end.y} ${y} ${end.y}`}><title>{row.label}</title></path>;
      })}
      {items.map(row=>{
        const point=positions.get(row.id)!;
        return <g key={row.id} data-filtered={query && !row.label.toLowerCase().includes(query) || undefined}
          role="button" aria-label={row.label} aria-pressed={selected===row.id} tabIndex={0}
          transform={`translate(${point.x} ${point.y})`} onClick={()=>setSelected(row.id)}
          onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();setSelected(row.id);}}}>
          <rect x="-84" y="-16" width="168" height="32" rx="7"/>
          <text x="0" y="4" textAnchor="middle">{row.label.length>24 ? row.label.slice(0,23)+"…" : row.label}</text>
        </g>;
      })}
    </svg></div>
    {found && <div className="action-row">
      <button type="button" onClick={()=>onLocate(editorSpan(found.span))}>Source line {found.span.start.line}</button>
      {mode==="ast" && (collapsed.includes(found.id) || links.some(row=>row.source===found.id)) &&
        <button type="button" onClick={()=>setCollapsed(previous=>previous.includes(found.id)?
          previous.filter(row=>row!==found.id):[...previous,found.id])}>{collapsed.includes(found.id)?"Expand subtree":"Collapse subtree"}</button>}
      <span>{found.label}</span>
    </div>}
    {items.length<total && <p>Showing {items.length} of {total} graph nodes. The full bounded report remains available in the associated inspector.</p>}
  </section>;
}
