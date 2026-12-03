import { useState } from "react";
import type { IntentionCandidate } from "../types/compiler";
import { CopyControl, FocusRegion } from "./WorkspaceControls";

export function ComparisonView({unified,onChange}: {unified:boolean;onChange:(value:boolean)=>void}) {
  return <div role="group" aria-label="Comparison view">
    <button type="button" aria-pressed={!unified} onClick={()=>onChange(false)}>Side by side</button>
    <button type="button" aria-pressed={unified} onClick={()=>onChange(true)}>Unified</button>
  </div>;
}

export function RepairDiff({ candidate, source, review = false }: { candidate: Pick<IntentionCandidate, "proposed_code" | "edits">; source: string; review?: boolean }) {
  const [unified,setUnified] = useState(false);
  const [expanded,setExpanded] = useState(false);
  const lines = source.split("\n");
  const contextSize = expanded ? 4 : 1;
  const diff = (focus?: React.ReactNode) => <div className="repair-diff enter" aria-label="Source changes">
    <div className="diff-toolbar">
      <ComparisonView unified={unified} onChange={setUnified}/>
      <button type="button" aria-pressed={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?"Less context":"More context"}</button>
      <CopyControl text={candidate.proposed_code} label="Copy proposed source"/>{focus}
    </div>
    {candidate.edits.map(edit => {
      const {start,end} = edit.span;
      const before = lines.slice(Math.max(0,start.line-1-contextSize),start.line-1);
      const after = lines.slice(end.line,end.line+contextSize);
      const prefix = (lines[start.line-1] ?? "").slice(0,start.column-1);
      const suffix = (lines[end.line-1] ?? "").slice(end.column-1);
      const context = (text:string[],number:number,key:string) => text.map((line,i)=>
        <span className="diff-context-line" key={key+(number+i)}><span className="diff-line-number">{number+i}</span><span className="diff-sign"> </span>{line}</span>);
      function changed(text:string,sign:string) {
        const parts = text.split("\n");
        return parts.map((part,i)=><span key={i} data-changed="true" data-sign={sign}>
          <span className="diff-line-number">{start.line+i}</span><span className="diff-sign">{sign}</span>
          {i===0 && prefix}<mark>{part}</mark>{i===parts.length-1 && suffix}
        </span>);
      }
      const above = context(before,start.line-before.length,"above");
      return <div key={JSON.stringify([start.offset,end.offset,edit.original,edit.proposed])} className="repair-location">
        <p>Line {start.line}, column {start.column}{end.line !== start.line && ` to line ${end.line}`}</p>
        {unified ? <div className="repair-pair diff-unified"><div><strong>Before and after</strong>
          <pre tabIndex={0}><code>{above}{changed(edit.original,"−")}{changed(edit.proposed,"+")}
            {context(after,start.line+edit.proposed.split("\n").length,"below")}</code></pre></div></div> :
          <div className="repair-pair">
            {([["Before",edit.original,"−"],["After",edit.proposed,"+"]] as const).map(([label,text,sign])=>
              <div key={label} className={label === "Before" ? "removed" : "added"}>
                <strong>{label}</strong><pre tabIndex={0}><code>{above}{changed(text,sign)}
                  {context(after,start.line+text.split("\n").length,"below")}</code></pre>
              </div>)}
          </div>}
      </div>;
    })}
  </div>;
  return review ? diff() : <FocusRegion label="Repair comparison">{diff}</FocusRegion>;
}
