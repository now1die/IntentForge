import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { IntentionCandidate } from "../types/compiler";
import { ComparisonView, RepairDiff } from "./RepairDiff";
import type { AuthoredIntention, WorkspaceDraft } from "./workspaceDraft";

type RecordedIdentity = {
  analysis?:string; revision?:string; sourceSnapshot?:number; evidence?:string[];
  worker?:{
    original:string; observations:number; diagnostic?:string;
    candidates:{id:string;status:string;observations:number}[];
  };
};
type RecordedCandidate = Pick<IntentionCandidate,"id"|"edits"|"proposed_code"|"compiler_valid"> & {label:string};

export type HistoryRecorder = (event:HistoryEvent["event"],source:string,detail:string,
  authored?:AuthoredIntention,candidates?:IntentionCandidate[],identity?:RecordedIdentity,snapshot?:WorkspaceDraft)=>number|undefined;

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

function commonEnds<T>(left:readonly T[], right:readonly T[]) {
  let leading=0, trailing=0;
  while (leading<Math.min(left.length,right.length) && left[leading]===right[leading]) leading++;
  while (trailing<Math.min(left.length,right.length)-leading && left[left.length-1-trailing]===right[right.length-1-trailing]) trailing++;
  return {leading,trailing};
}

type DiffRow={left?:number;right?:number;changed?:boolean};
function alignSnapshots(left:string[],right:string[]):DiffRow[] {
  const {leading,trailing}=commonEnds(left,right);
  const a=left.slice(leading,left.length-trailing),b=right.slice(leading,right.length-trailing);
  const rows:DiffRow[]=Array.from({length:leading},(_,i)=>({left:i,right:i}));
  function replace(from:number,to:number,countLeft:number,countRight:number) {
    for (let i=0;i<Math.max(countLeft,countRight);i++) rows.push({
      left:i<countLeft ? leading+from+i : undefined,right:i<countRight ? leading+to+i : undefined,changed:true,
    });
  }
  const columns=b.length+1;
  if (a.length*b.length<=200_000 && a.length && b.length) {
    const matches=new Uint16Array((a.length+1)*columns);
    for (let i=a.length-1;i>=0;i--) {
      for (let j=b.length-1;j>=0;j--) {
        matches[i*columns+j]=a[i]===b[j] ? 1+matches[(i+1)*columns+j+1]
          : Math.max(matches[(i+1)*columns+j],matches[i*columns+j+1]);
      }
    }
    let i=0,j=0,firstLeft=0,firstRight=0;
    while (i<a.length && j<b.length) {
      if (a[i]===b[j]) {
        replace(firstLeft,firstRight,i-firstLeft,j-firstRight);
        rows.push({left:leading+i,right:leading+j});
        firstLeft=++i;firstRight=++j;
      } else if (matches[(i+1)*columns+j]>=matches[i*columns+j+1]) i++;
      else j++;
    }
    replace(firstLeft,firstRight,a.length-firstLeft,b.length-firstRight);
  } else {
    replace(0,0,a.length,b.length);
  }
  for (let i=trailing;i>0;i--) rows.push({left:left.length-i,right:right.length-i});
  return rows;
}

function SnapshotDiff({ before, after }: { before:string;after:string }) {
  const [unified,setUnified]=useState(false);
  const {left,right,rows}=useMemo(()=>{
    const left=before.split("\n"),right=after.split("\n");
    return {left,right,rows:alignSnapshots(left,right)};
  },[before,after]);
  function renderLine(row:DiffRow, side:"left"|"right", key:string) {
    const index=row[side];
    if (index===undefined) return unified ? null : <span key={key}>{"\n"}</span>;
    const text=(side==="left" ? left : right)[index];
    const other=side==="left" ? row.right===undefined ? "" : right[row.right] :
      row.left===undefined ? "" : left[row.left];
    const sign=row.changed ? side==="left" ? "−" : "+" : " ";
    const tokens=(value:string)=>value.match(/\w+|\s+|[^\w\s]/gu) ?? [];
    const parts=tokens(text);
    const {leading,trailing}=row.changed ? commonEnds(parts,tokens(other)) : {leading:parts.length,trailing:0};
    return <span key={key} data-diff={row.changed ? side==="left" ? "removed" : "added" : undefined}>
      <b className="diff-line-number">{index+1}</b><b className="diff-sign">{sign}</b>
      {parts.slice(0,leading).join("")}{row.changed && <mark>{parts.slice(leading,parts.length-trailing).join("")}</mark>}
      {parts.slice(parts.length-trailing).join("")}{"\n"}</span>;
  }
  if (before===after) return <p>The selected sources are identical.</p>;
  return <>
    <ComparisonView unified={unified} onChange={setUnified}/>
    {unified ? <div className="timeline-diff diff-unified"><pre aria-label="Unified snapshot diff" tabIndex={0}>{rows.map((row,i)=>
      row.changed ? [renderLine(row,"left",`${i}a`),renderLine(row,"right",`${i}b`)] : renderLine(row,"right",String(i)))}</pre></div> :
      <div className="timeline-diff">
        <div><h4>Base snapshot</h4><pre tabIndex={0}>{rows.map((row,i)=>renderLine(row,"left",String(i)))}</pre></div>
        <div><h4>Comparison</h4><pre tabIndex={0}>{rows.map((row,i)=>renderLine(row,"right",String(i)))}</pre></div>
      </div>}
  </>;
}

export function RepairTimeline({ events, current, onRestore, onClear }: {
  events:HistoryEvent[];current:string;onRestore:(snapshot:WorkspaceDraft)=>void;onClear:()=>void;
}) {
  const [selection,setSelection]=useState<number|null>(null);
  const [comparison,setComparison]=useState("");
  const [reference,setReference]=useState("");
  const [eventFilter,setEventFilter]=useState("");
  const list=useRef<HTMLOListElement>(null);
  const visible=eventFilter ? events.filter(row=>row.event===eventFilter) : events;
  const entry=visible.find(row=>row.id===selection) ?? visible.at(-1);
  const currentStage=events.at(-1)?.id;
  useLayoutEffect(()=>{
    const items=list.current;
    const current=items?.querySelector<HTMLElement>("[aria-current=step]")?.parentElement;
    if (!items || !current) return;
    function position() {
      if (!items || !current) return;
      items.style.setProperty("--current-stage",`${current.offsetTop + current.clientHeight/2}px`);
    }
    position();
    const observer=new ResizeObserver(position);
    observer.observe(items);
    for (const row of items.children) observer.observe(row);
    return ()=>observer.disconnect();
  },[currentStage,eventFilter]);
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
      <ol ref={list} aria-label="Analysis and decisions" data-current-stage={visible.some(row=>row.id===currentStage) || undefined}>
        {visible.map(row=><li className="timeline-event" key={row.id}><button type="button"
          aria-current={row.id===currentStage ? "step" : undefined} aria-pressed={entry.id===row.id} onClick={()=>{
          setSelection(row.id);setComparison("");setReference("");
        }}>{row.event}<small>{new Date(row.at).toLocaleTimeString()}</small></button></li>)}
      </ol>
      <div className="timeline-inspector enter" key={entry.id}>
        <h4>{entry.event}</h4><p>{entry.detail}</p>
        {entry.identity && <details><summary>Recorded analysis identity</summary>
          <dl>{entry.identity.sourceSnapshot!==undefined && <><dt>Source snapshot</dt><dd>#{entry.identity.sourceSnapshot}</dd></>}
            {entry.identity.analysis && <><dt>Analysis and requirements</dt><dd><code>{entry.identity.analysis}</code></dd></>}
            <dt>Source revision</dt><dd><code>{entry.identity.revision ?? "Unavailable"}</code></dd>
            {!!entry.identity.evidence?.length && <><dt>Evidence references</dt>
              <dd><code>{entry.identity.evidence.join(", ")}</code></dd></>}</dl>
        </details>}
        {entry.identity?.worker && <details><summary>Recorded worker results</summary>
          <p>These observations belong to the recorded source and supplied inputs.</p>
          <dl><dt>Original</dt><dd>{entry.identity.worker.original.replaceAll("_"," ").toLowerCase()}
            {" · "}{entry.identity.worker.observations} observations</dd>
            {entry.identity.worker.diagnostic && <><dt>Runtime diagnostic</dt><dd>{entry.identity.worker.diagnostic}</dd></>}
            {entry.identity.worker.candidates.map(row=><div key={row.id}><dt>{row.id}</dt>
              <dd>{row.status.replaceAll("_"," ").toLowerCase()} · {row.observations} observations</dd></div>)}</dl>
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
