import { useMemo, useRef, useState } from "react";
import type { Lesson } from "./Examples";
import phase13 from "../../../benchmarks/reports/phase13-static-v1.json";
import phase12 from "../../../benchmarks/reports/phase12-static-v1.json";
import diagnostic from "../../../benchmarks/reports/phase15-external-diagnostic-v1.json";
import development from "../../../benchmarks/reports/phase15-semantic-development-v2.json";
import contractualDevelopment from "../../../benchmarks/reports/phase15-contractual-development-v3.json";
import extension from "../../../benchmarks/reports/phase15-documented-extension-v2.json";
import extensionSource from "../../../benchmarks/phase15_data/documented-extension-v2.json";
import primeCache from "../../../benchmarks/reports/phase15-documented-prime-cache-v2.json";
import primeCacheSource from "../../../benchmarks/phase15_data/documented-prime-cache-v2.json";
import bitWidth from "../../../benchmarks/reports/phase15-documented-bit-width-v2.json";
import bitWidthSource from "../../../benchmarks/phase15_data/documented-bit-width-v2.json";
import documented from "../../../benchmarks/reports/phase15-documented-pilot-v1.json";
import publishedCases from "../../../benchmarks/phase13_data/cases-v1.json";

const PASS="MATCHES_SUPPLIED_TESTS";
const historicalLabels=["13","12","115","11","105"] as const;
type Row = {id:string; family:string; cohort:string; name:string; actual:string; any:boolean; top:boolean; exact:boolean;
  generated:boolean; supplied:boolean; coverage?:string; source?:string; entry?:string; examples?: {arguments:(number|boolean)[];expected:number|boolean}[]};

const extensions = {
  extension: {report:extension, source:extensionSource, id:"guava-ascii-lookup"},
  primeCache: {report:primeCache, source:primeCacheSource, id:"sympy-prime-cache"},
  bitWidth: {report:bitWidth, source:bitWidthSource, id:"boltons-bit-width"},
};

const caseMetadata=new Map(publishedCases.map(row=>[row.id,row]));
function historicalData():Row[] {
  return historicalLabels.flatMap(name=>phase13.profiles[name].rows.map(row=>{
    const data=caseMetadata.get(row.id);
    return {id:row.id,family:data?.family ?? "Unclassified",cohort:row.origin ?? "correct-control",name,actual:row.original,
      any:row.candidates.some(item=>item.holdout===PASS),top:row.candidates[0]?.holdout===PASS,
      exact:row.candidates.some(item=>item.exact),generated:row.candidates.length>0,
      supplied:row.candidates.some(item=>item.discovery===PASS),source:data?.source,entry:data?.source.match(/\b(?:int|bool)\s+(\w+)\s*\(/)?.[1],
      examples:data?.vectors};
  }));
}
function phase15Data(dataset:"diagnostic"|"documented",mode:string):Row[] {
  const report=dataset==="documented" ? documented : diagnostic;
  return report.rows.filter(row=>row.mode===mode).flatMap(row=>Object.entries(row.profiles).map(([name,score])=>({
    id:row.id,family:row.family,cohort:row.cohort,name,actual:row.original,any:score.any_held_out,top:score.top1_held_out,
    exact:score.exact,generated:score.candidate_count>0,supplied:score.candidates.length>0 && (score.candidates as {supplied_status:string}[]).some(candidate=>candidate.supplied_status===PASS),
    source:row.source,entry:row.entry,examples:row.examples,
  })));
}
function developmentData(dataset:"development"|"contractualDevelopment", mode:string):Row[] {
  const report=dataset==="development" ? development : contractualDevelopment;
  return report.rows.filter(row=>row.mode===mode).flatMap(row=>Object.entries(row.profiles).map(([name,score])=>({
    id:`${row.partition}/${row.cohort}/${row.family}`,family:row.family,cohort:`${row.partition} · ${row.cohort}`,name,
    actual:row.original_matches ? PASS : "DIFFERS_FROM_AUTHORED_REFERENCE",
    any:score.pool_recall,top:score.top1,exact:score.pool_exact,generated:score.emitted>0,supplied:score.any_supplied,
    coverage:name==="contractual-v3" && "status" in row ? row.status : undefined,
  })));
}
function extensionData(dataset:keyof typeof extensions, mode:string):Row[] {
  const {report,source,id}=extensions[dataset];
  return report.rows.filter(row=>row.mode===mode).flatMap(row=>Object.entries(row.profiles).map(([name,score])=>({
    id:`${id}/${row.cohort}`,family:source.family,cohort:row.cohort,name,
    actual:row.cohort==="correct-controls" ? PASS : "DIFFERS_FROM_DOCUMENTED_REFERENCE",
    any:score.pool_recall,top:score.top1,exact:score.pool_exact,generated:score.emitted>0,supplied:score.any_supplied,
    coverage:name==="semantic-v2" ? row.semantic_status : undefined,
    entry:source.entry,source:row.cohort==="correct-controls" ? source.reference : source.source,
  })));
}
function measures(rows:Row[]) {
  const faults=rows.filter(row=>row.actual!==PASS), controls=rows.filter(row=>row.actual===PASS);
  const proposed=faults.filter(row=>row.generated);
  return {cases:rows.length,faults:faults.length,behavior:faults.filter(row=>row.any).length,top:faults.filter(row=>row.top).length,
    exact:faults.filter(row=>row.exact).length,supplied:faults.filter(row=>row.supplied).length,proposed:proposed.length,
    controls:controls.length,falseAlerts:controls.filter(row=>row.generated).length,abstain:rows.filter(row=>!row.generated).length};
}
const ratio=(a:number,b:number)=>b ? `${a}/${b}` : "Unavailable";
const displayName=(key:string)=>/^\d+$/.test(key)?"Profile "+key:key.replaceAll("-"," ");

export function ResearchDashboard({onLoad}: {onLoad:(lesson:Lesson)=>void}) {
  const [dataset,setDataset]=useState<"historical"|"diagnostic"|"documented"|"development"|"contractualDevelopment"|keyof typeof extensions>("historical");
  const [mode,setMode]=useState("examples");
  const [family,setFamily]=useState("");
  const [cohort,setCohort]=useState("");
  const [profile,setProfile]=useState("");
  const [failure,setFailure]=useState("");
  const [metric,setMetric]=useState<"behavior"|"top"|"exact">("behavior");
  const [exportState,setExportState]=useState("");
  const chart=useRef<SVGSVGElement>(null);
  const rows=useMemo(()=>{
    if (dataset==="historical") return historicalData();
    if (dataset==="development" || dataset==="contractualDevelopment") return developmentData(dataset,mode);
    if (dataset==="extension" || dataset==="primeCache" || dataset==="bitWidth") return extensionData(dataset,mode);
    return phase15Data(dataset,mode);
  },[dataset,mode]);
  const visible=useMemo(()=>rows.filter(row=>(!family || row.family===family) && (!cohort || row.cohort===cohort)
    && (!profile || row.name===profile)),[rows,family,cohort,profile]);
  const profiles=[...new Set(rows.map(row=>row.name))];
  const summaries=profiles.filter(name=>!profile || name===profile).map(name=>({name,...measures(visible.filter(row=>row.name===name))}));
  const failures=visible.filter(row=>row.actual!==PASS && !row.top);
  const inspected=failures.find(row=>`${row.name}/${row.id}`===failure);
  const clearFilters=()=>{setFamily("");setCohort("");setProfile("");setFailure("");};
  async function exportData(kind:"json"|"csv"|"svg"|"png") {
    try {
      const {saveFile,exportGraph}=await import("./graphExport");
      if (kind==="svg" || kind==="png") {
        if (chart.current) await exportGraph(chart.current,kind,"graph","Behavioral benchmark","intentforge-benchmark");
      } else {
        const values=kind==="json"?JSON.stringify({dataset,mode,filters:{family,cohort,profile},summaries,rows:visible},null,2)
          : ["Profile,Rows,Observed faults,Any held-out pass,Top held-out pass,Exact,Positive suggestions,Clean controls,False alerts,Abstentions",
            ...summaries.map(row=>[row.name,row.cases,row.faults,row.behavior,row.top,row.exact,row.proposed,
              row.controls,row.falseAlerts,row.abstain].join(","))].join("\n");
        saveFile(new Blob([values],{type:kind==="json"?"application/json":"text/csv"}),`intentforge-benchmark.${kind}`);
      }
      setExportState("Export prepared.");
    } catch {setExportState("The browser could not export this report.");}
  }
  return <section className="research-dashboard" aria-label="Benchmark dashboard">
    <h3>Benchmark explorer</h3>
    <p>{dataset==="historical" ? "Phase 13 frozen replay. The historical profile IDs share the same cases and supplied examples."
      : dataset==="diagnostic" ? "Externally sourced injected diagnostics. Two cases from one project."
      : dataset==="development" ? "Authored semantic development and selection. These results measure generator recall and ranking within the authored fixtures."
      : dataset==="contractualDevelopment" ? "Authored contractual v3 development and selection. Shared-pool rankings use the same v3 candidate set."
      : dataset==="extension" ? "Documented Guava extension. One defect and one matched correct control. Native and Mini-C versions agree over all 128 ASCII inputs."
      : dataset==="primeCache" ? `Documented SymPy extension. One defect and one matched correct control. Upstream and Mini-C versions agree on ${primeCache.fidelity.cache_and_rank_pairs} cache and rank pairs.`
      : dataset==="bitWidth" ? `Documented Boltons extension. One defect and one matched correct control. Upstream and Mini-C versions agree on ${bitWidth.fidelity.value_and_width_pairs} value and width pairs.`
      : "Documented pilot. Two defects from two unrelated projects. The sample and diversity requirements for promotion remain unmet."}</p>
    <div className="dashboard-controls action-row">
      <label>Dataset <select aria-label="Benchmark dataset" value={dataset} onChange={event=>{setDataset(event.target.value as typeof dataset);setMode("examples");clearFilters();}}>
        <option value="historical">Phase 13 frozen replay</option><option value="diagnostic">Phase 15 external diagnostics</option>
        <option value="documented">Phase 15 documented pilot</option><option value="development">Phase 15 authored development</option>
        <option value="contractualDevelopment">Contractual v3 authored development</option>
        <option value="extension">Phase 15 documented Guava extension</option>
        <option value="primeCache">Phase 15 documented SymPy extension</option>
        <option value="bitWidth">Phase 15 documented Boltons extension</option></select></label>
      {dataset!=="historical" && <label>Evidence mode <select aria-label="Benchmark evidence mode" value={mode}
        onChange={event=>{setMode(event.target.value);setFailure("");}}>
        <option value="examples">Supplied examples</option><option value="code_only">Code only</option>
        {dataset==="documented" && <option value="explicit">Explicit contract</option>}</select></label>}
      <label>Cohort <select aria-label="Benchmark cohort" value={cohort} onChange={event=>setCohort(event.target.value)}>
        <option value="">All cohorts</option>{[...new Set(rows.map(row=>row.cohort))].map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Defect family <select aria-label="Defect family" value={family} onChange={event=>setFamily(event.target.value)}>
        <option value="">All families</option>{[...new Set(rows.map(row=>row.family))].map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Profile <select aria-label="Benchmark profile" value={profile} onChange={event=>setProfile(event.target.value)}>
        <option value="">Compare profiles</option>{profiles.map(value=><option key={value} value={value}>{displayName(value)}</option>)}</select></label>
    </div>
    <label>Chart metric <select aria-label="Chart metric" value={metric} onChange={event=>setMetric(event.target.value as typeof metric)}>
      <option value="behavior">Any held-out pass</option><option value="top">Top-ranked held-out pass</option><option value="exact">Exact reference match</option>
    </select></label>
    <svg ref={chart} className="benchmark-chart" role="img" aria-label="Behavioral benchmark chart"
      viewBox={`0 0 600 ${46+summaries.length*37}`}>
      {summaries.map((row,index)=>{
        const y=26+index*37, value=row[metric];
        return <g key={row.name}><text x="12" y={y+15}>{displayName(row.name)}</text>
          <rect className="benchmark-track" x="166" y={y} width="350" height="20" rx="5"/>
          <rect className="benchmark-bar" x="166" y={y} width={row.faults ? (value/row.faults)*350 : 0} height="20" rx="5"/>
          <text x="527" y={y+15}>{ratio(value,row.faults)}</text></g>;
      })}
    </svg>
    <div className="table-scroll" role="region" aria-label="Scrollable benchmark metrics" tabIndex={0}><table aria-label="Benchmark metrics">
      <thead><tr><th>Profile</th><th>Exact</th><th>Held-out recall</th><th>Top-ranked precision</th><th>Supplied agreement</th>
        <th>Control suggestions</th><th>Abstentions</th></tr></thead><tbody>
        {summaries.map(row=><tr key={row.name}><th>{displayName(row.name)}</th><td>{ratio(row.exact,row.faults)}</td>
          <td>{ratio(row.behavior,row.faults)}</td><td>{ratio(row.top,row.proposed)}</td><td>{ratio(row.supplied,row.faults)}</td>
          <td>{ratio(row.falseAlerts,row.controls)}</td><td>{ratio(row.abstain,row.cases)}</td></tr>)}
      </tbody></table></div>
    <p>Precision is the share of proposed fault cases whose top candidate passed held-out tests. Control suggestions include static alternatives surfaced on already matching sources. A missing denominator is shown as unavailable.</p>
    <details><summary>Ablation comparison</summary>
      {dataset==="historical" ? <><p>Phase 12 frozen documented cohort. Only the variants in this table share its dataset.</p>
        <ul>{(["state","logical","initialization","coordinate","12"] as const).map(value=>{
          const report=phase12.profiles[value].metrics["adapted-real-defect"];
          return <li key={value}>{value==="12"?"Combined":value} · {ratio(report.behavioral.hits,report.behavioral.total)} held-out</li>;})}</ul></>
        : <ul>{summaries.filter(row=>row.name.startsWith("finite-") ||
          ["semantic-single","arithmetic-v1","v3-single","v3-logistic-without-semantic-context"].includes(row.name)).map(row=><li key={row.name}>
          {displayName(row.name)} · {ratio(row.behavior,row.faults)} held-out</li>)}</ul>}
    </details>
    <label>Inspect failed case <select aria-label="Inspect failed case" value={inspected ? failure : ""} onChange={event=>setFailure(event.target.value)}>
      <option value="">Choose a case</option>{failures.map(row=><option value={`${row.name}/${row.id}`} key={`${row.name}/${row.id}`}>
        {row.id} · {displayName(row.name)}</option>)}</select></label>
    {inspected && <section className="evidence-inspector"><h4>{inspected.id}</h4><p>{inspected.family} · {inspected.actual}</p>
      <p>{inspected.any ? "A lower-ranked candidate passed held-out tests" : inspected.generated ?
        "No candidate passed the required evidence checks" : "No candidate emitted"}</p>
      {inspected.coverage==="unsupported_domain" && <p>The frozen semantic profile does not support this program structure.</p>}
      {inspected.coverage==="no_compatible_edit" && <p>The frozen semantic profile found no compatible edit for the supplied examples.</p>}
      {inspected.source && <><pre role="region" aria-label="Benchmark case source" tabIndex={0}>{inspected.source}</pre><button type="button" onClick={()=>onLoad({
        name:inspected.id,description:"Recorded benchmark source",source:inspected.source!,level:"Advanced",topic:inspected.family,
        route:"intention",entry:inspected.entry,tests:inspected.examples?.map(row=>({args:row.arguments,expected_return:row.expected})),
      })}>Open case in Intention</button></>}
    </section>}
    <div className="action-row">
      {(["csv","json","svg","png"] as const).map(kind=><button type="button" key={kind}
        onClick={()=>void exportData(kind)}>Export {kind.toUpperCase()}</button>)}
      <button type="button" onClick={()=>window.print()}>Print benchmark report</button>
    </div>
    {exportState && <p role="status">{exportState}</p>}
  </section>;
}
