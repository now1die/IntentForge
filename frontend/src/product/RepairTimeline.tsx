import { useState } from "react";
import type { IntentionCandidate } from "../types/compiler";
import { RepairDiff } from "./RepairDiff";
import type { AuthoredIntention, WorkspaceDraft } from "./workspaceDraft";

type RecordedIdentity = { analysis?:string; revision?:string };
type RecordedCandidate = Pick<IntentionCandidate,"id"|"edits"|"proposed_code"|"compiler_valid"> & {label:string};

export type HistoryRecorder = (event:HistoryEvent["event"],source:string,detail:string,
  authored?:AuthoredIntention,candidates?:IntentionCandidate[],identity?:RecordedIdentity,snapshot?:WorkspaceDraft)=>void;

export type HistoryEvent = {
  schemaVersion: 1;
  id: number;
  event: "Original snapshot"|"Requirements"|"Compiler analysis"|"Intention analysis"|"Candidate generation"|
    "Compiler validation"|"Behavioral verification"|"Abstention"|"Repair approved"|"Original retained"|"Snapshot restored";
  at: number;
  detail: string;
  snapshot: WorkspaceDraft;
  identity?: RecordedIdentity;
  candidates?: RecordedCandidate[];
};

function SnapshotDiff({ before, after }: { before:string;after:string }) {
  const left=before.split("\n"),right=after.split("\n");
  let leading=0, trailing=0;
  while (leading<Math.min(left.length,right.length) && left[leading]===right[leading]) leading++;
  while (trailing<Math.min(left.length,right.length)-leading && left[left.length-1-trailing]===right[right.length-1-trailing]) trailing++;
  return <div className="timeline-diff">
    <div><h4>Base snapshot</h4><pre>{left.map((line,index)=><span key={index}
      data-diff={index>=leading && index<left.length-trailing ? "removed" : undefined}>{line+"\n"}</span>)}</pre></div>
    <div><h4>Comparison</h4><pre>{right.map((line,index)=><span key={index}
      data-diff={index>=leading && index<right.length-trailing ? "added" : undefined}>{line+"\n"}</span>)}</pre></div>
  </div>;
}

export function RepairTimeline({ events, current, onRestore, onClear }: {
  events:HistoryEvent[];current:string;onRestore:(snapshot:WorkspaceDraft)=>void;onClear:()=>void;
}) {
  const [selection,setSelection]=useState<number|null>(null);
  const [comparison,setComparison]=useState("");
  const [reference,setReference]=useState("");
  const [eventFilter,setEventFilter]=useState("");
  const visible=eventFilter ? events.filter(row=>row.event===eventFilter) : events;
  const entry=visible.find(row=>row.id===selection) ?? visible.at(-1);
  const selectedCandidate=entry?.candidates?.find(row=>row.id===comparison);
  const left=entry?.candidates?.find(row=>row.id===reference)?.proposed_code ?? entry?.snapshot.code ?? "";
  const difference=selectedCandidate?.proposed_code ??
    events.find(row=>String(row.id)===comparison)?.snapshot.code ?? current;
  if (!entry) return <p>No history recorded in this session.</p>;
  return <section aria-label="Repair timeline" className="repair-timeline">
    <p>History stays in this tab. Restore any snapshot as a fresh draft.</p>
    <label>Event type <select aria-label="History event type" value={eventFilter} onChange={event=>{
      setEventFilter(event.target.value);setReference("");setComparison("");
    }}><option value="">All events</option>{[...new Set(events.map(row=>row.event))].map(type=>
      <option key={type}>{type}</option>)}</select></label>
    <div className="timeline-layout">
      <ol aria-label="Analysis and decisions">
        {visible.map(row=><li key={row.id}><button type="button" aria-pressed={entry.id===row.id} onClick={()=>{
          setSelection(row.id);setComparison("");setReference("");
        }}>{row.event}<small>{new Date(row.at).toLocaleTimeString()}</small></button></li>)}
      </ol>
      <div className="timeline-inspector enter" key={entry.id}>
        <h4>{entry.event}</h4><p>{entry.detail}</p>
        {entry.identity?.analysis && <details><summary>Recorded analysis identity</summary>
          <dl><dt>Analysis</dt><dd><code>{entry.identity.analysis}</code></dd>
            <dt>Source revision</dt><dd><code>{entry.identity.revision ?? "Unavailable"}</code></dd></dl>
        </details>}
        {entry.snapshot.intention && <details><summary>Authored expectations</summary>
          <p>{entry.snapshot.intention.mode.replaceAll("_"," ")} · {entry.snapshot.intention.entry || "No selected function"} · {
            entry.snapshot.intention.rows.length} cases</p>
          {entry.snapshot.intention.rows.map((row,index)=><p key={index}><code>{row.args.join(", ")} → {row.expected}</code></p>)}
          {Object.entries(entry.snapshot.intention.fields).filter(([,value])=>value).map(([name,value])=>
            <p key={name}>{name} · <code>{value}</code></p>)}</details>}
        <label>Compare snapshot with <select value={comparison} onChange={event=>setComparison(event.target.value)}>
          <option value="">Current source</option>
          {events.filter(row=>row.id!==entry.id).map(row=><option value={row.id} key={row.id}>#{row.id} · {row.event}</option>)}
          {entry.candidates?.map(row=><option value={row.id} key={row.id}>{row.label}</option>)}
        </select></label>
        {(entry.candidates?.length ?? 0)>1 && <label>Base for comparison <select aria-label="Base for comparison" value={reference}
          onChange={event=>setReference(event.target.value)}>
          <option value="">Recorded original</option>{entry.candidates?.map(row=>
            <option value={row.id} key={row.id}>{row.label}</option>)}</select></label>}
        {selectedCandidate && !reference ? <>
          <p>{selectedCandidate.compiler_valid ? "Compiler validation passed for this recorded candidate." : "Compiler diagnostics remained for this recorded candidate."}</p>
          <RepairDiff key={selectedCandidate.id} candidate={selectedCandidate} source={left} review/>
        </> : <SnapshotDiff before={left} after={difference}/>}
        <div className="action-row">
          <button type="button" onClick={()=>onRestore(entry.snapshot)}>Restore snapshot</button>
          <button type="button" onClick={()=>{if(window.confirm("Clear this session's recorded repair history?"))onClear();}}>Clear session history</button>
        </div>
      </div>
    </div>
  </section>;
}
