import { useState } from "react";
import type { WorkspaceDraft } from "./workspaceDraft";

export type HistoryEvent = {
  id: number;
  event: "Requirements"|"Compiler analysis"|"Intention analysis"|"Behavioral verification"|"Repair approved"|"Original retained";
  at: number;
  detail: string;
  snapshot: WorkspaceDraft;
  candidates?: {id:string;source:string;label:string}[];
};

function SnapshotDiff({ before, after }: { before:string;after:string }) {
  const left=before.split("\n"),right=after.split("\n");
  let leading=0, trailing=0;
  while (leading<Math.min(left.length,right.length) && left[leading]===right[leading]) leading++;
  while (trailing<Math.min(left.length,right.length)-leading && left[left.length-1-trailing]===right[right.length-1-trailing]) trailing++;
  return <div className="timeline-diff">
    <div><h4>Recorded original</h4><pre>{left.map((line,index)=><span key={index}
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
  const entry=events.find(row=>row.id===selection) ?? events.at(-1);
  const difference=entry?.candidates?.find(row=>row.id===comparison)?.source ??
    events.find(row=>String(row.id)===comparison)?.snapshot.code ?? current;
  if (!entry) return <p>No history recorded in this session.</p>;
  return <section aria-label="Repair timeline" className="repair-timeline">
    <p>History stays in this tab. Restore any snapshot as a fresh draft.</p>
    <div className="timeline-layout">
      <ol aria-label="Analysis and decisions">
        {events.map(row=><li key={row.id}><button type="button" aria-pressed={entry.id===row.id} onClick={()=>{
          setSelection(row.id);setComparison("");
        }}>{row.event}<small>{new Date(row.at).toLocaleTimeString()}</small></button></li>)}
      </ol>
      <div className="timeline-inspector enter" key={entry.id}>
        <h4>{entry.event}</h4><p>{entry.detail}</p>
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
        <SnapshotDiff before={entry.snapshot.code} after={difference}/>
        <div className="action-row">
          <button type="button" onClick={()=>onRestore(entry.snapshot)}>Restore snapshot</button>
          <button type="button" onClick={()=>{if(window.confirm("Clear this session's recorded repair history?"))onClear();}}>Clear session history</button>
        </div>
      </div>
    </div>
  </section>;
}
