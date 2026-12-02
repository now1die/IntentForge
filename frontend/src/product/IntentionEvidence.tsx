import { useEffect, useId, useMemo, useRef, useState } from "react";
import { verifyBehavior } from "../services/api";
import type { VerificationResponse } from "../components/InteractiveBehavior";
import type { IntentionCandidate, IntentionEvidence as CandidateFact, IntentionResponse, SourceSpan } from "../types/compiler";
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

function factIdentity(fact: CandidateFact) {
  return JSON.stringify([fact.kind,fact.detail,fact.span?.start.offset,fact.span?.end.offset]);
}

function CandidateEvidenceComparison({ report, verification, onLocate, onCandidate }: {
  report:IntentionResponse; verification?:VerificationResponse|null; onLocate:(span:SourceSpan)=>void;
  onCandidate?:(id:string)=>void;
}) {
  const [leftId,setLeft]=useState(report.candidates[0].id);
  const [rightId,setRight]=useState(report.candidates[1].id);
  const left=report.candidates.find(row=>row.id===leftId) ?? report.candidates[0];
  const right=report.candidates.find(row=>row.id===rightId) ?? report.candidates.find(row=>row.id!==left.id)!;
  const rightFacts=new Set(right.evidence.map(factIdentity));
  const shared=left.evidence.filter(fact=>rightFacts.has(factIdentity(fact)));
  const sharedKeys=new Set(shared.map(factIdentity));
  const facts=(rows:CandidateFact[])=> rows.length
    ? <ul>{rows.map((fact,index)=><li key={index}>{fact.detail} {fact.span &&
        <button type="button" onClick={()=>onLocate(fact.span!)}>Line {fact.span.start.line}</button>}</li>)}</ul>
    : <p>None recorded.</p>;

  return <details>
    <summary>Compare candidate evidence</summary>
    <div className="action-row">
      <label>First candidate <select value={left.id} onChange={event=>setLeft(event.target.value)}>
        {report.candidates.filter(row=>row.id!==right.id).map(row=><option key={row.id}>{row.id}</option>)}
      </select></label>
      <label>Second candidate <select value={right.id} onChange={event=>setRight(event.target.value)}>
        {report.candidates.filter(row=>row.id!==left.id).map(row=><option key={row.id}>{row.id}</option>)}
      </select></label>
    </div>
    <p>Engine ordering · {report.ranking.replaceAll("_"," ").toLowerCase()}. Review the compiler and runtime evidence alongside rank.</p>
    <h4>Shared supporting evidence</h4>
    {facts(shared)}
    <div className="candidate-evidence-comparison">
      {[left,right].map(candidate=>{
        const rank=report.candidates.indexOf(candidate)+1;
        const observed=verification?.candidates.find(item=>item.source===candidate.proposed_code);
        return <section className="evidence-inspector" key={candidate.id} aria-label={`Candidate ${candidate.id} comparison`}>
          <h4>{candidate.id}</h4>
          <p>Engine rank {rank} · {candidate.category.replaceAll("_"," ").toLowerCase()}</p>
          <dl><dt>Compiler</dt><dd>{candidate.compiler_valid?"Passed":"Diagnostics remain"}</dd>
            <dt>Runtime</dt><dd>{observed?.behavior.status.replaceAll("_"," ").toLowerCase() ?? "Unverified"}</dd></dl>
          <h5>Proposed changes</h5>
          <ul>{candidate.edits.map((edit,index)=><li key={index}>
            <button type="button" onClick={()=>onLocate(edit.span)}>Line {edit.span.start.line}</button>{" "}
            <del><code>{edit.original || "Empty"}</code></del>{" → "}<ins><code>{edit.proposed || "Empty"}</code></ins>
          </li>)}</ul>
          {onCandidate && <button type="button" onClick={()=>onCandidate(candidate.id)}>Show diff for {candidate.id}</button>}
          <h5>Candidate-specific support</h5>{facts(candidate.evidence.filter(fact=>!sharedKeys.has(factIdentity(fact))))}
          <h5>Contradicting observations</h5>{facts(candidate.counter_evidence ?? [])}
        </section>;
      })}
    </div>
  </details>;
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
  const selectedItem=items.find(item=>item.id===selected);
  if (selectedItem && !visible.includes(selectedItem)) visible[visible.length-1]=selectedItem;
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
        return other && <li key={index}><button type="button" onClick={()=>{
          if (!visible.some(item=>item.id===other.id)) {
            setCandidate(other.candidate ?? "");
            setProvenance(other.modality);
          }
          setSelected(other.id);
        }}>{row.kind} · {other.label}</button></li>;
      })}</ul>}
    </section>}
    {report.candidates.length>1 && <CandidateEvidenceComparison report={report} onLocate={onLocate} onCandidate={onCandidate}
      verification={verification?.program===network.source.revision ? verification : null}/>}
  </div>;
}

function ExperimentalWorkerComparison({ report, candidate, source }: {
  report:Experiment; candidate:Experiment["candidates"][number]; source:string;
}) {
  const request=useRef<AbortController|null>(null);
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState<string[]>([]);
  useEffect(()=>()=>request.current?.abort(),[]);

  async function compare() {
    if (request.current || !report.entry || !report.vectors?.length || !candidate.revision) return;
    const controller=new AbortController();
    request.current=controller;
    setBusy(true);
    setResult([]);
    try {
      const parameters={entry_point:report.entry,vectors:report.vectors,engine_version:13,compare_candidates:false,trace:false};
      const statuses=[];
      for (const [program,digest] of [[source,report.revision],[candidate.source,candidate.revision]]) {
        const reply=await verifyBehavior({...parameters,source:program},controller.signal);
        if (controller.signal.aborted) return;
        if (reply.program!==digest || reply.original?.entry_point!==report.entry || reply.availability.status!=="available") {
          setResult(["Private comparison unavailable."]);
          return;
        }
        statuses.push(reply.original.status.replaceAll("_"," ").toLowerCase());
      }
      setResult([`Original · ${statuses[0]}`,`Candidate · ${statuses[1]}`]);
    } catch {
      if (!controller.signal.aborted) setResult(["Private comparison unavailable."]);
    } finally {
      if (!controller.signal.aborted) {
        request.current=null;
        setBusy(false);
      }
    }
  }

  return <>
    <button type="button" onClick={()=>void compare()} disabled={busy}>{busy ? "Comparing on private worker…" : "Compare supplied tests on private worker"}</button>
    {result.length>0 && <div role="status">{result.map(text=><p key={text}>{text}</p>)}</div>}
  </>;
}

export function ExperimentEvidence({ report, onLocate, workerSource }: {
  report:Experiment;onLocate:(span:SourceSpan)=>void;workerSource?:string;
}) {
  const semantic = report.profile==="phase15-semantic-v2" || report.profile==="phase15-contractual-v3";
  const title = semantic ? "Experimental semantic search" : "Experimental arithmetic search";
  return <section className="evidence-inspector" aria-label={title}>
    <h4>{title}</h4>
    <p>{report.status.replaceAll("_"," ")} · {report.trials} trials.</p>
    {report.clarification && <p>{report.clarification}</p>}
    {Boolean(report.hypotheses?.length) && <details><summary>Source-grounded hypotheses</summary>
      <ul>{report.hypotheses?.map(row=><li key={row.id}>
        <button type="button" onClick={()=>onLocate(editorSpan(row.span))}>Line {row.span.start.line}</button>{" "}
        {row.operator.replaceAll("_"," ")} · {row.function} · {row.validation}
      </li>)}</ul>
    </details>}
    {report.candidates.map((row,index)=><details key={row.id}><summary>Candidate {index+1} · {row.edits.length} edits</summary>
      <p>Compiler-valid · {row.validation==="compiler_valid_and_static_contract_structure" ? "selected expression matches the contract"
        : row.validation==="compiler_valid_and_static_contract_and_examples" ? "selected expression and supplied examples agree"
        : "static agreement on supplied inputs"} · runtime unverified</p>
      {row.edits.map((edit,i)=><button key={i} type="button" onClick={()=>onLocate(editorSpan(edit.span))}>
        Line {edit.span.start.line} → {edit.replacement}</button>)}
      <pre>{row.source}</pre>
      {workerSource!==undefined && row.revision && Boolean(report.vectors?.length) &&
        <ExperimentalWorkerComparison key={`${report.analysis}/${row.id}`} report={report} candidate={row} source={workerSource}/>}
    </details>)}
    {!!report.partial_observations?.length && <><h4>Inputs awaiting expectations</h4>
      {report.partial_observations.map(row=><p key={JSON.stringify(row.arguments)}>
        Input {row.arguments.map(String).join(", ")} · original static prediction {String(row.original_static_prediction ?? "unknown")}
      </p>)}</>}
    {!!report.probes.length && <><h4>Distinguishing inputs</h4><p>Supply the expected output for one of these inputs to distinguish the candidates.</p>
      {report.probes.map(row=><p key={row.arguments.join(",")}>Input {row.arguments.join(", ")} · candidate predictions {
        report.candidates.map(candidate=>String(row.static_predictions[candidate.id] ?? "unknown")).join(", ")
      }</p>)}</>}
  </section>;
}
