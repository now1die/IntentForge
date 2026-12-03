import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import type { BehaviorEvidence, Span } from "../components/BehaviorDemo";
import type { SourceSpan } from "../types/compiler";

type Value = number | boolean | null;
export type Frame = { id: string; parent?: string | null; function: string; arguments: Value[] };
export type Change = {
  operation: "declare" | "write" | "read" | "remove";
  instance: string;
  binding: string;
  frame?: string | null;
  name: string;
  type_name: string;
  storage?: "parameter" | "local" | "global" | null;
  index?: number | null;
  length?: number | null;
  value?: Value;
};
export type RuntimeSpan = Span & { end: Span["start"] };
export type RecordedEvent = {
  sequence: number;
  vector: number;
  step: number;
  kind: string;
  mapping: "exact" | "source" | "none";
  span?: RuntimeSpan | null;
  block?: string | null;
  edge?: string | null;
  frame?: Frame | null;
  changes: Change[];
  outcome?: Value;
  detail?: string | null;
};
export type Playback = { schema_version: 1; source: { revision: string }; events: RecordedEvent[]; truncated: boolean };
export type Cursor = {
  span?: RuntimeSpan | null;
  activeFunction?: string;
  block?: number;
  frames: readonly RecordedEvent[];
};

function toSourceSpan(span: Span & {end?: Span["start"]}): SourceSpan {
  return {start:{...span.start,offset:0},end:{...(span.end ?? span.start),offset:0}};
}

const valueLabel = (value?: Value) => value == null ? "Uninitialized" : String(value);
const blockNumber = (block?: string | null) => block ? Number(block.split(":").at(-1)) : undefined;

function recover(records: readonly RecordedEvent[]) {
  const values = new Map<string, { change: Change; previous?: Value; cells: Map<number, Change>;
    latestCell?: number; declaredAt?: RuntimeSpan | null }>();
  const frames: Frame[] = [];
  for (const event of records) {
    const frame = event.frame;
    if (frame) {
      const index = frames.findIndex(row => row.id === frame.id);
      if (event.kind === "leave") { if (index >= 0) frames.length = index; }
      else if (index < 0) frames.push(frame);
      else frames.length = index + 1;
    }
    for (const change of event.changes) {
      const previous = values.get(change.instance);
      if (change.operation === "remove") values.delete(change.instance);
      if (change.operation === "declare") values.set(change.instance, {change, cells:new Map(), declaredAt:event.span});
      if (change.operation === "write" && previous) {
        if (change.index == null) {
          previous.previous = previous.change.value;
          previous.change = change;
        } else {
          previous.cells.set(change.index, change);
          previous.latestCell=change.index;
        }
      }
    }
  }
  return {frames, values};
}

function ArrayCells({ change, cells, current, latestCell, sequence }: {
  change: Change; cells: Map<number, Change>; current?: Change; latestCell?: number; sequence?: number;
}) {
  const [manual, setManual] = useState<{sequence?: number; page: number}>();
  const length = change.length ?? 0;
  const page = manual && manual.sequence === sequence ? manual.page : Math.floor((current?.index ?? latestCell ?? 0) / 12);
  const start = page * 12;
  return <div><p>{length} elements · {cells.size} modified {cells.size===1 ? "cell" : "cells"}</p>
    {latestCell!==undefined && <p>Last modified index <code>{latestCell}</code></p>}
    {current?.index!=null && <p>Observed {current.operation} at index <code>{current.index}</code></p>}
    <ol className="execution-cells" start={start}>
      {Array.from({length:Math.min(length-start,12)},(_,i)=> {
        const index = start+i;
        return <li key={index} data-changed={current?.index === index || undefined}>
          <code>[{index}]</code> {valueLabel(cells.has(index) ? cells.get(index)?.value : change.value)}
          {current?.index===index && <small> · {current.operation}</small>}
        </li>;
      })}
    </ol>
    {length > 12 && <div className="action-row">
      <button type="button" disabled={page===0} onClick={()=>setManual({sequence,page:page-1})}>Previous elements</button>
      <button type="button" disabled={start+12>=length} onClick={()=>setManual({sequence,page:page+1})}>Next elements</button>
    </div>}
  </div>;
}

export function ExecutionPlayback({ result, onCursor, onLocate }: {
  result: BehaviorEvidence;
  onCursor: (cursor: Cursor | null)=>void;
  onLocate: (span: SourceSpan)=>void;
}) {
  const [vector,setVector] = useState(0);
  const [position,setPosition] = useState(0);
  const [playing,setPlaying] = useState(false);
  const [speed,setSpeed] = useState(1);
  const [follow,setFollow] = useState(true);
  const [frameId,setFrameId] = useState("");
  const execution = result.execution;
  const recorded = execution?.playback;
  const timeline = useMemo(() => (recorded?.events ?? execution?.trace.map((row,sequence):RecordedEvent=>({
    ...row, sequence, span:row.span ? {...row.span,end:row.span.start} : null,
    mapping:row.span ? "source" : "none", changes:[],
  })) ?? []).filter(row=>row.vector===vector),[recorded,execution,vector]);
  const last = timeline.length-1;
  const event = timeline[position];
  const frames = useMemo(()=>timeline.slice(0,position+1),[timeline,position]);
  const recovered = useMemo(()=>recover(frames),[frames]);
  const current = event?.kind === "leave" ? recovered.frames.at(-1) : event?.frame;
  const effectiveFrame = recovered.frames.find(row=>row.id===frameId) ?? current;
  const observation = result.observations[vector];
  const issue = execution?.issue && (execution.issue.vector === null || execution.issue.vector === vector)
    ? execution.issue : null;
  const faultPosition = issue ? timeline.findIndex(row=>row.kind==="fault" && row.detail===issue.code) : -1;
  const exactBlock = event?.mapping==="exact" && event.frame?.id===current?.id ? event.block : null;
  useLayoutEffect(() => {
    onCursor(event ? {span:follow ? event.span : null, activeFunction:current?.function,
      block:blockNumber(exactBlock), frames} : null);
  },[event,follow,current?.function,exactBlock,frames,onCursor]);
  useLayoutEffect(()=>()=>onCursor(null),[onCursor]);
  useEffect(()=>{
    if (!playing || position>=last || document.hidden) return;
    const stop = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener("visibilitychange",stop);
    let frame=0;
    const timer=window.setTimeout(()=>{
      frame=requestAnimationFrame(()=>{
        if (document.hidden) return;
        setPosition(position+1);
        if (position+1===last) setPlaying(false);
      });
    },480/speed);
    return ()=>{
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange",stop);
    };
  },[position,last,playing,speed]);
  function jump(index: number) {
    setPlaying(false);
    setPosition(Math.max(0,Math.min(last,index)));
  }
  return <section className="execution-player trace-player" aria-label="Execution trace playback">
    <h3>Execution trace <small>{event ? position+1 : 0} / {timeline.length}</small></h3>
    <div className="action-row">
      <label>Input <select value={vector} onChange={e=>{setVector(Number(e.target.value));jump(0);setFrameId("");}}>
        {execution?.vectors.map((row,index)=><option value={index} key={index}>{JSON.stringify(row.arguments)}</option>)}
      </select></label>
      <label>Speed <select value={speed} onChange={e=>setSpeed(Number(e.target.value))}>
        {[.25,.5,1,2,4].map(rate=><option key={rate} value={rate}>{rate}×</option>)}
      </select></label>
      <label><input type="checkbox" checked={follow} onChange={e=>setFollow(e.target.checked)}/> Follow source</label>
    </div>
    <div className="action-row">
      <button type="button" onClick={()=>jump(0)} disabled={position===0}>First event</button>
      <button type="button" onClick={()=>jump(position-1)} disabled={position===0}>Previous step</button>
      <button type="button" disabled={last<1} onClick={()=>{if (position===last) setPosition(0); setPlaying(!playing);}}>
        {playing ? "Pause trace" : position===last ? "Replay trace" : "Play trace"}
      </button>
      <button type="button" onClick={()=>jump(position+1)} disabled={position>=last}>Next step</button>
      <button type="button" onClick={()=>jump(last)} disabled={position>=last}>Last event</button>
    </div>
    {event && <>
      <label>Trace position <input type="range" min={0} max={last} value={position} onChange={e=>jump(Number(e.target.value))}/></label>
      <p key={event.sequence} className="execution-position"><code>{event.kind.replaceAll("_"," ").toLowerCase()} · step {event.step} · {event.mapping === "exact" ? "Exact CFG" : event.mapping === "source" ? "Source only" : "Location unavailable"}</code>
        {current?.function && <> · {current.function}</>}
        {event.detail && <> · {event.detail}</>}
        {event.outcome != null && <> · {String(event.outcome)}</>}
        {event.span && <button type="button" onClick={()=>onLocate(toSourceSpan(event.span!))}>Line {event.span.start.line}, column {event.span.start.column}</button>}
      </p>
    </>}
    {(recorded?.truncated ?? execution?.trace_truncated) && <p>Recording reached its limit. Later events may be unavailable.</p>}
    {issue ? <p className="p14-error trace-runtime-issue" data-trace-current={event?.kind==="fault" || undefined}><strong>{issue.code}</strong> · {issue.message}
      {faultPosition>=0 && <button type="button" onClick={()=>jump(faultPosition)}>Jump to recorded fault</button>}
      {issue.span && <button type="button" onClick={()=>onLocate(toSourceSpan(issue.span!))}>Show runtime location</button>}</p>
      : observation ? <p>Observed <strong>{String(observation.actual)}</strong> · expected <strong>{String(observation.vector.expected)}</strong>
        {" · "}{observation.actual===observation.vector.expected ? "Matches supplied expectation" : "Differs from supplied expectation"}</p>
      : <p>No observed return value for this input.</p>}
    {!timeline.length && <p>No recorded events for this input.</p>}
    {recorded && <div className="execution-state">
      <section><h4>Call stack</h4>
        {recovered.frames.length ? <ol>{recovered.frames.map((frame,index)=><li key={frame.id} className="trace-frame">
          <button type="button" aria-current={current?.id===frame.id ? "step" : undefined}
            aria-pressed={effectiveFrame?.id===frame.id} onClick={()=>setFrameId(frame.id)}>
            {frame.function}({frame.arguments.map(String).join(", ")})</button> <small>Depth {index+1} · {frame.id}</small>
        </li>)}</ol> : <p>No active frame at this event.</p>}
      </section>
      <section><h4>Recorded variables</h4>
        {[...recovered.values.values()].filter(({change})=>change.frame==null || change.frame===effectiveFrame?.id).map(({change,previous,cells,latestCell,declaredAt})=>{
          const changed=event?.changes.find(row=>row.instance===change.instance);
          const writes=timeline.flatMap((row,index)=>row.changes.filter(edit=>edit.instance===change.instance)
            .map(edit=>({row,index,edit})));
          return <details key={change.instance} data-changed={changed?.operation==="write" || undefined}>
            <summary><strong>{change.name}</strong> · {change.type_name} · {change.storage ?? (change.frame ? "frame" : "global")}
              {change.length == null && <> · {valueLabel(change.value)}</>}
              {previous !== undefined && <> (previous {valueLabel(previous)})</>}
              {declaredAt && <> · declared on line {declaredAt.start.line}</>}
            </summary>
            {change.length != null && <ArrayCells change={change} cells={cells} current={changed}
              latestCell={latestCell} sequence={event?.sequence}/>}
            <ol className="execution-history">{writes.map(({row,index,edit})=><li key={row.sequence}>
              <button type="button" onClick={()=>jump(index)}>Event {index+1} · {edit.operation}
                {edit.index != null && <> [{edit.index}]</>}{edit.operation!=="remove" && <> · {valueLabel(edit.value)}</>}
                {row.span && <> · line {row.span.start.line}</>}
              </button>
            </li>)}</ol>
          </details>;
        })}
      </section>
    </div>}
  </section>;
}
