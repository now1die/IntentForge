import { useEffect, useId, useMemo, useRef, useState } from "react";
import { verifyBehaviorWithCapacityRetry } from "../services/api";
import type { VerificationResponse } from "../components/InteractiveBehavior";
import type { IntentionCandidate, IntentionEvidence as CandidateFact, IntentionResponse, SourceSpan } from "../types/compiler";
import { editorSpan, type EvidenceItem, type EvidenceNetwork, type Experiment } from "../types/intelligence";

function isEvidenceLimit(item:EvidenceItem|undefined) {
  return item?.provider==="FINITE_DOMAIN" || item?.provider==="MISSING_REQUIREMENT";
}

const evidenceIcons:Record<string,string> = {
  "×":"M2 2L8 8 M8 2L2 8",
  "✓":"M1 5L4 8L9 2",
  "?":"M2 3C2 0 8 0 8 3C8 5 5 5 5 7 M5 9h.1",
  "◇":"M5 0L10 5L5 10L0 5Z",
  "↔":"M0 5H10 M0 5L3 2 M0 5L3 8 M10 5L7 2 M10 5L7 8",
  "+":"M1 5H9 M5 1V9",
  "·":"M5 4v2",
};

function evidencePresentation(item:EvidenceItem, effects:ReadonlySet<string>|undefined) {
  if (item.kind==="validation") {
    if (effects?.has("contradicts")) return {tone:"failure",caption:"Failed check",symbol:"×",radius:3};
    if (effects?.has("validates")) return {tone:"support",caption:"Passed check",symbol:"✓",radius:14};
    return {tone:"uncertain",caption:"Inconclusive check",symbol:"?",radius:14};
  }
  switch (item.kind) {
    case "requirement": return {tone:"requirement",caption:"Requirement",symbol:"◇",radius:14};
    case "candidate": return {tone:"repair",caption:"Candidate",symbol:"↔",radius:14};
    case "contradiction": return isEvidenceLimit(item)
      ? {tone:"uncertain",caption:"Evidence limit",symbol:"?",radius:14}
      : {tone:"failure",caption:"Counterevidence",symbol:"×",radius:3};
    case "abstention": return {tone:"uncertain",caption:"Abstention",symbol:"?",radius:14};
    case "hypothesis": return {tone:"uncertain",caption:"Hypothesis",symbol:"?",radius:14};
    case "assumption": return {tone:"uncertain",caption:"Assumption",symbol:"?",radius:14};
    default: return effects?.has("supports") && item.kind==="observation"
      ? {tone:"support",caption:"Supporting fact",symbol:"+",radius:8}
      : {tone:"neutral",caption:item.kind==="source" ? "Source" : "Observation",symbol:"·",radius:5};
  }
}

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

function EvidenceDiagram({ items, relations, candidateNumbers, selected, onSelect }: {
  candidateNumbers:ReadonlyMap<string,number>; items:EvidenceItem[]; relations:EvidenceNetwork["relations"]; selected:string; onSelect:(id:string)=>void;
}) {
  const marker=useId();
  const lanes=[["source","requirement","observation","assumption","contradiction"],["hypothesis","candidate","abstention"],["validation"]];
  const layout=new Map<string,{x:number;y:number}>();
  const byId=new Map(items.map(item=>[item.id,item]));
  const effects=new Map<string,Set<string>>();
  for (const relation of relations) {
    const kinds=effects.get(relation.source) ?? new Set<string>();
    kinds.add(relation.kind);
    effects.set(relation.source,kinds);
  }
  for (const [lane,kinds] of lanes.entries()) {
    items.filter(item=>kinds.includes(item.kind)).forEach((item,index)=>layout.set(item.id,{x:110+lane*220,y:36+index*53}));
  }
  const height=Math.max(150,...[...layout.values()].map(row=>row.y+30));
  return <div className="evidence-graph-scroll" role="region" aria-label="Scrollable intention evidence" tabIndex={0}>
    <svg className="evidence-graph" viewBox={`0 0 660 ${height}`}
    role="group" aria-label="Intention evidence graph">
    <defs><marker id={marker} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M0 0L8 4 0 8Z" fill="currentColor"/></marker>
      <clipPath id={`${marker}-label`}><rect x="-82" y="0" width="164" height="15"/></clipPath>
    </defs>
    {relations.map(edge=>{
      const from=layout.get(edge.source),to=layout.get(edge.target);
      if (!from || !to) return null;
      const side=from.x===to.x ? 1 : Math.sign(to.x-from.x);
      const start={x:from.x+side*92,y:from.y};
      const end={x:to.x+(from.x===to.x ? 1 : -side)*92,y:to.y};
      const middle=(start.x+end.x)/2;
      const bend=from.x===to.x ? middle+23 : middle;
      const evidenceLimit=edge.kind==="contradicts" && isEvidenceLimit(byId.get(edge.source));
      return <path key={JSON.stringify([edge.source,edge.target,edge.kind])} pathLength="1" className="evidence-link" markerEnd={`url(#${marker})`}
        data-evidence-limit={evidenceLimit || undefined}
        data-relationship={edge.kind} d={`M${start.x} ${start.y} C${bend} ${start.y} ${bend} ${end.y} ${end.x} ${end.y}`}>
        <title>{evidenceLimit ? "evidence limit" : edge.kind}</title>
      </path>;
    })}
    {items.map(item=>{
      const point=layout.get(item.id);
      if (!point) return null;
      const {tone,caption,symbol,radius}=evidencePresentation(item,effects.get(item.id));
      const label=item.label.replaceAll("_"," ");
      const number=item.kind==="candidate" && item.candidate ? candidateNumbers.get(item.candidate) : undefined;
      const displayCaption=number ? `${caption} ${number}` : caption;
      const accessibleLabel=number ? `${caption} · ${label} · option ${number}` : `${caption} · ${label}`;
      return <g className="relationship-node" key={item.id} role="button" tabIndex={0} aria-label={accessibleLabel} aria-pressed={item.id===selected}
        data-kind={item.kind} data-tone={tone} onClick={()=>onSelect(item.id)} onKeyDown={event=>{
          if (event.key==="Enter" || event.key===" ") {event.preventDefault();onSelect(item.id);}
        }} transform={`translate(${point.x} ${point.y})`}>
        <rect x="-92" y="-18" width="184" height="36" rx={radius}/>
        <path d={evidenceIcons[symbol]} transform="translate(-82 -12)" aria-hidden="true" className="evidence-symbol"/>
        <text className="evidence-caption" x="-66" y="-3">{displayCaption}</text>
        <text x="-82" y="11" clipPath={`url(#${marker}-label)`}>{` · ${label}`}</text>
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

export function IntentionEvidence({ report, source, verification, onLocate, onCandidate }: {
  report:IntentionResponse; source:string; verification?:VerificationResponse|null; onLocate:(span:SourceSpan)=>void;
  onCandidate?:(id:string)=>void;
}) {
  const [mode,setMode]=useState<"graph"|"list">("graph");
  const [candidate,setCandidate]=useState("");
  const [selected,setSelected]=useState("source");
  const [provenance,setProvenance]=useState("");
  const network=useMemo(()=>report.presentation ? withWorker(report.presentation,report.candidates,verification) : undefined,[report,verification]);
  if (!network) return null;
  const ambiguous=report.candidates.length>1;
  const candidateNumbers=new Map(ambiguous ? report.candidates.map((row,index)=>[row.id,index+1]) : []);
  const items=network.items.filter(row=>(!candidate || !row.candidate || candidate===row.candidate)
    && (!provenance || provenance===row.modality));
  const visible=items.slice(0,60);
  const selectedItem=items.find(item=>item.id===selected);
  if (selectedItem && !visible.includes(selectedItem)) visible[visible.length-1]=selectedItem;
  const current=visible.find(row=>row.id===selected) ?? visible[0];
  const byId=new Map(network.items.map(row=>[row.id,row]));
  const relevant=network.relations.filter(row=>row.source===current?.id || row.target===current?.id);
  const line=current?.span?.start.line;
  const excerpt=line ? source.split(/\r\n?|\n/)[line-1]?.trim().slice(0,160) : undefined;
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
      <EvidenceDiagram items={visible} relations={network.relations} candidateNumbers={candidateNumbers} selected={current?.id ?? ""} onSelect={setSelected}/></>
      : <ul className="evidence-list">{visible.map(row=><li key={row.id}><button type="button" aria-pressed={row.id===current?.id}
        onClick={()=>setSelected(row.id)}>{row.kind} · {row.label}
          {ambiguous && row.kind==="candidate" && row.candidate && <> · option {candidateNumbers.get(row.candidate)}</>}</button></li>)}</ul>}
    {items.length>visible.length && <p>Showing the first {visible.length} items. Filter to inspect a narrower set.</p>}
    {current && <section className="evidence-inspector" aria-label="Selected intention evidence">
      <h4>{current.label.replaceAll("_"," ")}</h4><p>{current.modality} · {current.provider}</p>
      {current.span && <button type="button" onClick={()=>onLocate(editorSpan(current.span!))}>Source line {line}</button>}
      {excerpt && <pre aria-label="Source excerpt"><code>{excerpt}</code></pre>}
      {current.kind==="candidate" && !byId.has(`runtime:${current.candidate}`) && <p>Behavior remains unverified for this candidate.</p>}
      {current.candidate && onCandidate && <button type="button" onClick={()=>onCandidate(current.candidate!)}>Show candidate diff</button>}
      {!!relevant.length && <ul>{relevant.map((row,index)=>{
        const other=byId.get(row.source===current.id?row.target:row.source);
        return other && <li key={index}><button type="button" onClick={()=>{
          if (!visible.some(item=>item.id===other.id)) {
            setCandidate(other.candidate ?? "");
            setProvenance(other.modality);
          }
          setSelected(other.id);
        }}>{row.kind==="contradicts" && isEvidenceLimit(byId.get(row.source)) ? "evidence limit" : row.kind} · {other.label}</button></li>;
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
        const reply=await verifyBehaviorWithCapacityRetry({...parameters,source:program},controller.signal);
        if (controller.signal.aborted) return;
        if (reply.availability.status!=="available") {
          setResult(["Private comparison unavailable.", reply.availability.detail]);
          return;
        }
        const executed=reply.original?.execution?.vectors;
        if (reply.program!==digest || reply.original?.program!==digest || reply.original.entry_point!==report.entry ||
            !executed || executed.length!==parameters.vectors.length || executed.some((vector,index)=>{
              const supplied=parameters.vectors[index];
              return vector.expected!==supplied.expected || vector.arguments.length!==supplied.arguments.length ||
                vector.arguments.some((value,arg)=>value!==supplied.arguments[arg]);
            })) {
          setResult(["Private comparison evidence did not match this source, entry point, and test set."]);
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
  const bounded = report.profile==="phase15-bounded-v4";
  const semantic = bounded || report.profile==="phase15-semantic-v2" || report.profile==="phase15-contractual-v3";
  const title = semantic ? "Experimental semantic search" : "Experimental arithmetic search";
  const domain = report.contract_domain;
  return <section className="evidence-inspector" aria-label={title}>
    <h4>{title}</h4>
    <p>{report.status.replaceAll("_"," ")} · {report.trials} trials.</p>
    {bounded && <p>Bounded v4</p>}
    {report.clarification && <p>{report.clarification}</p>}
    {domain?.status==="checked_returns" && <p>Checked static returns for all {domain.size} declared inputs.</p>}
    {domain?.status==="undefined_return" && <p>Static counterexample: ({domain.counterexample?.join(", ")})
      {domain.issue ? ` · ${domain.issue.replaceAll("_"," ").toLowerCase()}` : ""}.</p>}
    {domain?.status==="too_large" && <p>The {domain.size}-input domain exceeds the exhaustive check limit.</p>}
    {domain?.status==="unbounded" && <p>Declare a finite interval for each integer parameter to check the full domain.</p>}
    {domain?.status==="incomplete" && <p>The static domain check stopped after {domain.checked} of {domain.size} inputs.</p>}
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
