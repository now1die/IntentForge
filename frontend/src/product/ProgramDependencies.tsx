import { useState } from "react";
import { editorSpan, type ProgramEvidence, type ProgramFunction } from "../types/intelligence";
import type { SourceSpan } from "../types/compiler";

export function ProgramDependencies({ evidence, fn, onLocate, relationships = false }: {
  evidence: ProgramEvidence; fn: ProgramFunction; onLocate: (span:SourceSpan)=>void; relationships?: boolean;
}) {
  const [binding,setBinding] = useState("");
  const [returnsOnly,setReturnsOnly] = useState(false);
  const symbols = new Map(evidence.bindings.map(symbol=>[symbol.id,symbol]));
  const blocks = new Map(fn.blocks.map(block=>[block.id,block]));
  const name = (id: string) => symbols.get(id)?.name ?? id;
  const dependencies = fn.dependencies.filter(row=>
    (!binding || row.binding===binding) && (!returnsOnly || blocks.get(row.use)?.kind==="return"));
  const returnContract=fn.successful_int_return;
  const globalValues=Object.entries(fn.global_postconditions ?? {});
  if (relationships) return <section className="relation-details">
    <h3>Call sites and arguments</h3><p>{fn.complete ? "Bounded call summaries" : "Partial call summaries"} · {fn.recursion.toLowerCase()}</p>
    {fn.call_sites.map((call,index)=><details key={index}><summary>{fn.name} → {call.target ?? "unknown target"}</summary>
      <button type="button" onClick={()=>onLocate(editorSpan(call.span))}>Source line {call.span.start.line}</button>
      <ul>{call.arguments.map(arg=><li key={arg.position}>Argument {arg.position+1} → {arg.parameter ?? "unknown parameter"}
        {arg.dependencies.length>0 && <> · uses {arg.dependencies.map(name).join(", ")}</>}
        {arg.span && <button type="button" onClick={()=>onLocate(editorSpan(arg.span!))}>Argument {arg.position+1} source</button>}</li>)}</ul>
      <p>{call.callee_result_inputs===null ? "Argument dependencies for the callee return are unavailable."
        : call.callee_result_inputs.length ? `Callee return may depend on argument positions ${call.callee_result_inputs.map(position=>position+1).join(", ")}.`
        : "The bounded summary found no argument dependencies for the callee return."}</p>
      {call.callee_global_effects && <ul>
        {(["reads","writes"] as const).flatMap(mode=>call.callee_global_effects![mode].map(id=>{
          const global=symbols.get(id);
          return global && <li key={`${mode}/${id}`}><button type="button" onClick={()=>onLocate(editorSpan(global.declaration))}>
            Callee may {mode==="reads" ? "read" : "write"} {global.name}
          </button></li>;
        }))}
      </ul>}
      {call.callee_global_effects===null && <p>Global effects at this call are unknown.</p>}
      {Object.entries(call.callee_global_effects?.established_values ?? {}).map(([id,value])=>
        <p key={id}>After a successful call, {name(id)} equals {String(value)}.</p>)}
      <p>{call.feeds_return ? "May contribute to the return value." : "No return dependency recorded."}</p>
    </details>)}
    {!fn.call_sites.length && <p>No reachable call sites in this summary.</p>}
    {returnContract && <section aria-label="Successful integer return bounds">
      <h4>Successful integer return bounds</h4>
      <p>Every successful return is within [{returnContract.interval.join(", ")}].
        {returnContract.direct_callees.length>0 && <> Includes bounds from {returnContract.direct_callees.join(", ")}.</>}</p>
      <ul>{returnContract.return_blocks.map(id=>{
        const block=blocks.get(id);
        return block && <li key={id}>
          <button type="button" onClick={()=>onLocate(editorSpan(block.span))}>
            Return on line {block.span.start.line}</button>
        </li>;
      })}</ul>
    </section>}
    {globalValues.length>0 && <section aria-label="Global values after successful return">
      <h4>Global values after successful return</h4>
      <ul>{globalValues.map(([id,value])=><li key={id}>{name(id)} equals {String(value)}.</li>)}</ul>
    </section>}
    {fn.effects_unknown && <p>Transitive effects are incomplete. The reported global sets conservatively include possible accesses.</p>}
    {Boolean(fn.recursive_component?.length) && <p>Recursive component · {fn.recursive_component?.join(", ")}</p>}
    <dl><dt>Possible global reads</dt><dd>{fn.global_reads.map(name).join(", ") || "None recorded"}</dd>
      <dt>Possible global writes</dt><dd>{fn.global_writes.map(name).join(", ") || "None recorded"}</dd>
      <dt>Return may depend on arguments</dt><dd>{fn.return_parameter_inputs.map(index=>index+1).join(", ") || "None recorded"}</dd></dl>
  </section>;
  return <section className="relation-details">
    <h3>Definition-to-use relationships</h3>
    <p>{fn.complete ? "Complete within the bounded analysis domain." : "Partial analysis. Some relationships may be missing."} All reported links are possible reaching definitions.</p>
    <div className="action-row">
      <label>Lexical binding <select value={binding} onChange={event=>setBinding(event.target.value)}>
        <option value="">All referenced bindings</option>
        {[...new Set(fn.dependencies.map(dep=>dep.binding))].map(id=><option key={id} value={id}>
          {name(id)} · declaration line {symbols.get(id)?.declaration.start.line} · {symbols.get(id)?.scope}</option>)}
      </select></label>
      <label><input type="checkbox" checked={returnsOnly} onChange={event=>setReturnsOnly(event.target.checked)}/> Return uses only</label>
    </div>
    <div className="table-scroll" role="region" aria-label="Scrollable reaching definitions" tabIndex={0}>
      <table aria-label="Reaching definitions"><thead><tr><th>Binding</th><th>Definition</th><th>Use</th><th>At use</th></tr></thead><tbody>
      {dependencies.map(({definition,use,binding},index)=>{
        const from=blocks.get(definition)!;
        const to=blocks.get(use)!;
        return <tr key={index}><th scope="row">{name(binding)}</th><td><button type="button" onClick={()=>onLocate(editorSpan(from.span))}>
          B{from.ordinal} · {from.kind==="entry" ? "entry or unknown" : `line ${from.span.start.line}`}</button></td>
          <td><button type="button" onClick={()=>onLocate(editorSpan(to.span))}>B{to.ordinal} · line {to.span.start.line}</button></td>
          <td>{to.initialization[binding]?.replaceAll("_"," ").toLowerCase() ?? "Unknown"}</td></tr>;
      })}
    </tbody></table></div>{!dependencies.length && <p>No reaching definitions recorded for this selection.</p>}
  </section>;
}


export function ArrayInitialization({ evidence, fn, onLocate }: {
  evidence: ProgramEvidence; fn: ProgramFunction; onLocate: (span:SourceSpan)=>void;
}) {
  const names = new Map(evidence.bindings.map(symbol=>[symbol.id,symbol.name]));
  const rows=fn.blocks.flatMap(block=>(block.array_state ?? []).map(state=>({block,state})));
  if (!rows.length) return null;
  return <section className="relation-details">
    <h3>Array initialization at block entry</h3>
    <p>The initialized prefix starts at zero and ends before the first cell without definite initialization. Possible indices include definite indices.</p>
    <div className="table-scroll" role="region" aria-label="Scrollable array initialization" tabIndex={0}>
      <table><thead><tr><th>Array</th><th>Block</th><th>Capacity</th><th>Initialized prefix</th>
        <th>Definitely initialized indices</th><th>Possibly initialized indices</th></tr></thead>
        <tbody>{rows.map(({block,state})=><tr key={`${block.id}/${state.binding}`}>
          <th scope="row">{names.get(state.binding) ?? state.binding}</th>
          <td><button type="button" onClick={()=>onLocate(editorSpan(block.span))}>
            B{block.ordinal} · line {block.span.start.line}</button></td>
          <td>{state.capacity}</td><td>{state.initialized_prefix}</td>
          <td>{state.definitely_initialized.join(", ") || "None established"}</td>
          <td>{state.possibly_initialized.join(", ") || "None recorded"}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}

export function LogicalArrayRegions({ evidence, fn, onLocate }: {
  evidence: ProgramEvidence; fn: ProgramFunction; onLocate: (span:SourceSpan)=>void;
}) {
  if (!fn.array_regions?.length) return null;
  const names = new Map(evidence.bindings.map(symbol=>[symbol.id,symbol.name]));
  const blocks = new Map(fn.blocks.map(block=>[block.id,block]));
  return <section className="relation-details" aria-label="Logical array scan regions">
    <h3>Logical array scan regions</h3>
    <p>These bounds describe indices used by the scan. Cell initialization is reported separately.</p>
    <ul>{fn.array_regions.map(region=>{
      const length=names.get(region.length_binding) ?? region.length_binding;
      const header=blocks.get(region.header);
      return <li key={`${region.header}/${region.binding}`}>
        <p><strong>{names.get(region.binding) ?? region.binding}</strong> scans [{region.first_index}, {length}).
          {" "}{region.bound_status==="proven" ? "Source guards prove the capacity bound." : `Requires 0 ≤ ${length} ≤ ${region.capacity}.`}</p>
        {region.initializes_on_guard_exit && <p>Every cell in this prefix is initialized when the loop exits through its guard.</p>}
        {header && <button type="button" onClick={()=>onLocate(editorSpan(header.span))}>Scan on line {header.span.start.line}</button>}
        {region.guard_blocks.map(id=>{
          const guard=blocks.get(id);
          return guard && <button type="button" key={id} onClick={()=>onLocate(editorSpan(guard.span))}>
            Guard on line {guard.span.start.line}</button>;
        })}
      </li>;
    })}</ul>
  </section>;
}

export function ArrayReadPreconditions({ evidence, fn, onLocate }: {
  evidence: ProgramEvidence; fn: ProgramFunction; onLocate: (span:SourceSpan)=>void;
}) {
  if (!fn.array_read_preconditions?.length) return null;
  const names = new Map(evidence.bindings.map(symbol=>[symbol.id,symbol.name]));
  const blocks = new Map(fn.blocks.map(block=>[block.id,block]));
  return <section className="relation-details" aria-label="Array read preconditions">
    <h3>Array read preconditions</h3>
    <ul>{fn.array_read_preconditions.map(read=>{
      const block=blocks.get(read.block);
      return <li key={read.block}>
        <p>The read from <strong>{names.get(read.binding) ?? read.binding}</strong> requires {names.get(read.parameter) ?? read.parameter} in [{read.interval.join(", ")}].
          {" "}{read.guard_status==="covered" ? "Source guards establish this range." : "The analysis found no proof of the full range."}</p>
        {block && <button type="button" onClick={()=>onLocate(editorSpan(block.span))}>Read on line {block.span.start.line}</button>}
        {read.guard_blocks.map(id=>{
          const guard=blocks.get(id);
          return guard && <button type="button" key={id} onClick={()=>onLocate(editorSpan(guard.span))}>
            Guard on line {guard.span.start.line}</button>;
        })}
      </li>;
    })}</ul>
    <p>Each range concerns array capacity. Initialization is tracked separately.</p>
  </section>;
}
