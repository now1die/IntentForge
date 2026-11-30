import { useId, useMemo, useState } from "react";
import type { VerificationResponse } from "../components/InteractiveBehavior";
import type { IntentionCandidate, IntentionResponse, SourceSpan } from "../types/compiler";
import { editorSpan, type EvidenceItem, type EvidenceNetwork, type Experiment } from "../types/intelligence";

function withWorker(network: EvidenceNetwork, candidates: IntentionCandidate[], verification?: VerificationResponse | null) {
  if (verification?.program !== network.source.revision) return network;
  const items=[...network.items], relations=[...network.relations];
  const original = verification.original;
  if (original) items.push({id:"runtime:original",kind:"validation",modality:"observation",
    label:original.status,provider:"restricted Mini-C worker"});
  if (original) relations.push({source:"runtime:original",target:"source",
    kind:original.status==="MISMATCHES_SUPPLIED_TESTS" ? "contradicts" :
      original.status==="MATCHES_SUPPLIED_TESTS" ? "validates" : "unknown"});
  for (const candidate of candidates) {
    const outcome=verification.candidates.find(row=>row.source===candidate.proposed_code);
    const item=items.find(row=>row.kind==="candidate" && row.candidate===candidate.id);
    if (!outcome || !item) continue;
    const status=outcome.behavior.status, id=`runtime:${candidate.id}`;
    items.push({id,kind:"validation",modality:"observation",label:status,provider:"restricted Mini-C worker",candidate:candidate.id});
    relations.push({source:id,target:item.id,kind:status==="MATCHES_SUPPLIED_TESTS"?"validates":
      status==="MISMATCHES_SUPPLIED_TESTS"?"contradicts":"unknown"});
  }
  return {...network,items,relations};
}

function EvidenceDiagram({ items, relations, selected, onSelect }: {
  items:EvidenceItem[]; relations:EvidenceNetwork["relations"]; selected:string; onSelect:(id:string)=>void;
}) {
  const marker=useId();
  const lanes=[["source","requirement","observation","contradiction"],["hypothesis","candidate","abstention"],["validation"]];
  const layout=new Map<string,{x:number;y:number}>();
  for (const [lane,kinds] of lanes.entries()) {
    items.filter(item=>kinds.includes(item.kind)).forEach((item,index)=>layout.set(item.id,{x:110+lane*220,y:36+index*53}));
  }
  const height=Math.max(150,...[...layout.values()].map(row=>row.y+30));
  return <div className="evidence-graph-scroll"><svg className="evidence-graph" viewBox={`0 0 660 ${height}`}
    role="group" aria-label="Intention evidence graph">
    <defs><marker id={marker} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M0 0L8 4 0 8Z" fill="currentColor"/></marker></defs>
    {relations.map((edge,index)=>{
      const from=layout.get(edge.source),to=layout.get(edge.target);
      if (!from || !to) return null;
      const start=from.x===to.x?from:{x:from.x+Math.sign(to.x-from.x)*92,y:from.y};
      const end=from.x===to.x?to:{x:to.x-Math.sign(to.x-from.x)*92,y:to.y};
      const middle=(start.x+end.x)/2;
      return <path key={index} pathLength="1" className="evidence-link" markerEnd={`url(#${marker})`}
        data-relationship={edge.kind} d={`M${start.x} ${start.y} C${middle} ${start.y} ${middle} ${end.y} ${end.x} ${end.y}`}>
        <title>{edge.kind}</title>
      </path>;
    })}
    {items.map(item=>{
      const point=layout.get(item.id);
      if (!point) return null;
      return <g key={item.id} role="button" tabIndex={0} aria-label={item.label} aria-pressed={item.id===selected}
        data-kind={item.kind} onClick={()=>onSelect(item.id)} onKeyDown={event=>{
          if (event.key==="Enter" || event.key===" ") {event.preventDefault();onSelect(item.id);}
        }} transform={`translate(${point.x} ${point.y})`}>
        <rect x="-92" y="-18" width="184" height="36" rx="8"/>
        <text textAnchor="middle" y="4">{item.kind} · {item.label.length>20 ? item.label.slice(0,19)+"…" : item.label}</text>
      </g>;
    })}
  </svg></div>;
}

export function IntentionEvidence({ report, verification, onLocate, onCandidate }: {
  report:IntentionResponse; verification?:VerificationResponse|null; onLocate:(span:SourceSpan)=>void;
  onCandidate?:(id:string)=>void;
}) {
  const [mode,setMode]=useState<"graph"|"list">("graph");
  const [candidate,setCandidate]=useState("");
  const [selected,setSelected]=useState("source");
  const [provenance,setProvenance]=useState("");
  const network=useMemo(()=>report.presentation ? withWorker(report.presentation,report.candidates,verification) : undefined,[report,verification]);
  if (!network) return null;
  const items=network.items.filter(row=>(!candidate || !row.candidate || candidate===row.candidate)
    && (!provenance || provenance===row.modality));
  const visible=items.slice(0,60);
  const current=visible.find(row=>row.id===selected) ?? visible[0];
  const byId=new Map(network.items.map(row=>[row.id,row]));
  const relevant=network.relations.filter(row=>row.source===current?.id || row.target===current?.id);
  return <div className="intention-evidence">
    <div className="action-row">
      <button type="button" aria-pressed={mode==="graph"} onClick={()=>setMode("graph")}>Graph view</button>
      <button type="button" aria-pressed={mode==="list"} onClick={()=>setMode("list")}>List view</button>
      <label>Evidence candidate <select value={candidate} onChange={event=>setCandidate(event.target.value)}>
        <option value="">All candidates</option>{report.candidates.map(row=><option key={row.id}>{row.id}</option>)}</select></label>
      <label>Provenance <select value={provenance} onChange={event=>setProvenance(event.target.value)}>
        <option value="">All evidence</option>{[...new Set(network.items.map(row=>row.modality))].map(value=>
          <option key={value}>{value}</option>)}</select></label>
    </div>
    {mode==="graph" ? <><p>Connections describe support, contradiction, requirements, edits or validation.</p>
      <EvidenceDiagram items={visible} relations={network.relations} selected={current?.id ?? ""} onSelect={setSelected}/></>
      : <ul className="evidence-list">{visible.map(row=><li key={row.id}><button type="button" aria-pressed={row.id===current?.id}
        onClick={()=>setSelected(row.id)}>{row.kind} · {row.label}</button></li>)}</ul>}
    {items.length>visible.length && <p>Showing the first {visible.length} items. Filter to inspect a narrower set.</p>}
    {current && <section className="evidence-inspector" aria-label="Selected intention evidence">
      <h4>{current.label.replaceAll("_"," ")}</h4><p>{current.modality} · {current.provider}</p>
      {current.span && <button type="button" onClick={()=>onLocate(editorSpan(current.span!))}>Source line {current.span.start.line}</button>}
      {current.candidate && onCandidate && <button type="button" onClick={()=>onCandidate(current.candidate!)}>Show candidate diff</button>}
      {!!relevant.length && <ul>{relevant.map((row,index)=>{
        const other=byId.get(row.source===current.id?row.target:row.source);
        return <li key={index}>{row.kind} · {other?.label}</li>;
      })}</ul>}
    </section>}
    {report.candidates.length>1 && <details>
      <summary>Compare candidate evidence</summary><div className="table-scroll">
        <table><thead><tr><th>Candidate</th><th>Compiler</th><th>Runtime</th></tr></thead>
        <tbody>{report.candidates.map(row=><tr key={row.id}><th>{row.id}</th>
          <td>{row.compiler_valid?"Passed":"Diagnostics remain"}</td>
          <td>{verification?.program===network.source.revision && verification.candidates.find(item=>item.source===row.proposed_code)
            ?.behavior.status.replaceAll("_"," ").toLowerCase() || "Unverified"}</td></tr>)}</tbody></table>
      </div>
    </details>}
  </div>;
}

export function ExperimentEvidence({ report, onLocate }: {report:Experiment;onLocate:(span:SourceSpan)=>void}) {
  return <section className="evidence-inspector" aria-label="Experimental arithmetic evidence">
    <h4>Experimental arithmetic search</h4>
    <p>{report.status.replaceAll("_"," ")} · {report.trials} trials. Static agreement on supplied inputs.</p>
    {report.candidates.map((row,index)=><details key={row.id}><summary>Candidate {index+1} · {row.edits.length} edits</summary>
      <p>Compiler-valid · runtime unverified</p>
      {row.edits.map((edit,i)=><button key={i} type="button" onClick={()=>onLocate(editorSpan(edit.span))}>
        Line {edit.span.start.line} → {edit.replacement}</button>)}
      <pre>{row.source}</pre></details>)}
    {!!report.probes.length && <><h4>Distinguishing inputs</h4><p>Supply the expected output for one of these inputs to distinguish the candidates.</p>
      {report.probes.map(row=><p key={row.arguments.join(",")}>Input {row.arguments.join(", ")} · candidate predictions {
        report.candidates.map(candidate=>String(row.static_predictions[candidate.id] ?? "unknown")).join(", ")
      }</p>)}</>}
  </section>;
}
