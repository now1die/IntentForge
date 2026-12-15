import { WorkspaceSkeleton } from "./WorkspaceSkeleton";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { Lesson } from "./Examples";
import phase13 from "../../../benchmarks/reports/phase13-static-v1.json";
import phase12 from "../../../benchmarks/reports/phase12-static-v1.json";
import diagnostic from "../../../benchmarks/reports/phase15-external-diagnostic-v1.json";
import extension from "../../../benchmarks/reports/phase15-documented-extension-v2.json";
import extensionSource from "../../../benchmarks/phase15_data/documented-extension-v2.json";
import primeCache from "../../../benchmarks/reports/phase15-documented-prime-cache-v2.json";
import primeCacheSource from "../../../benchmarks/phase15_data/documented-prime-cache-v2.json";
import bitWidth from "../../../benchmarks/reports/phase15-documented-bit-width-v2.json";
import bitWidthSource from "../../../benchmarks/phase15_data/documented-bit-width-v2.json";
import tickDifference from "../../../benchmarks/reports/phase15-documented-tick-difference-v3.json";
import tickDifferenceSource from "../../../benchmarks/phase15_data/documented-tick-difference-v3.json";
import median from "../../../benchmarks/reports/phase15-documented-cyberchef-median-v3.json";
import medianSource from "../../../benchmarks/phase15_data/documented-cyberchef-median-v3.json";
import cpythonTier from "../../../benchmarks/reports/phase15-documented-cpython-tier-thresholds-v2.json";
import cpythonTierSource from "../../../benchmarks/phase15_data/documented-cpython-tier-thresholds-v2.json";
import rayBisect from "../../../benchmarks/reports/phase15-documented-ray-bisect-indices-v3.json";
import rayBisectSource from "../../../benchmarks/phase15_data/documented-ray-bisect-indices-v3.json";
import quteTab from "../../../benchmarks/reports/phase15-documented-qutebrowser-tab-parity-v3.json";
import quteTabSource from "../../../benchmarks/phase15_data/documented-qutebrowser-tab-parity-v3.json";
import petgraphBound from "../../../benchmarks/reports/phase15-documented-petgraph-node-bound-v3.json";
import petgraphBoundSource from "../../../benchmarks/phase15_data/documented-petgraph-node-bound-v3.json";
import htopUid from "../../../benchmarks/reports/phase15-documented-htop-uid-width-v3.json";
import htopUidSource from "../../../benchmarks/phase15_data/documented-htop-uid-width-v3.json";
import mplGlyph from "../../../benchmarks/reports/phase15-documented-matplotlib-terminal-glyph-v3.json";
import mplGlyphSource from "../../../benchmarks/phase15_data/documented-matplotlib-terminal-glyph-v3.json";
import gncQuarter from "../../../benchmarks/reports/phase15-documented-gnucash-fiscal-quarter-v3.json";
import gncQuarterSource from "../../../benchmarks/phase15_data/documented-gnucash-fiscal-quarter-v3.json";
import daskLookback from "../../../benchmarks/reports/phase15-documented-dask-rolling-lookback-v3.json";
import daskLookbackSource from "../../../benchmarks/phase15_data/documented-dask-rolling-lookback-v3.json";
import threeKeyframe from "../../../benchmarks/reports/phase15-documented-three-keyframe-origin-v3.json";
import threeKeyframeSource from "../../../benchmarks/phase15_data/documented-three-keyframe-origin-v3.json";
import ttdSnow from "../../../benchmarks/reports/phase15-documented-openttd-road-snow-v3.json";
import ttdSnowSource from "../../../benchmarks/phase15_data/documented-openttd-road-snow-v3.json";
import processingLines from "../../../benchmarks/reports/phase15-documented-processing-stack-lines-v3.json";
import processingLinesSource from "../../../benchmarks/phase15_data/documented-processing-stack-lines-v3.json";
import narwhalsDuration from "../../../benchmarks/reports/phase15-documented-narwhals-duration-seconds-v2.json";
import narwhalsDurationSource from "../../../benchmarks/phase15_data/documented-narwhals-duration-seconds-v2.json";
import gtestShard from "../../../benchmarks/reports/phase15-documented-googletest-shard-display-v2.json";
import gtestShardSource from "../../../benchmarks/phase15_data/documented-googletest-shard-display-v2.json";
import tennisRound from "../../../benchmarks/reports/phase15-documented-tennis-round-robin-v4.json";
import tennisRoundSource from "../../../benchmarks/phase15_data/documented-tennis-round-robin-v4.json";
import luantiSplit from "../../../benchmarks/reports/phase15-documented-luanti-trailing-split-v4.json";
import luantiSplitSource from "../../../benchmarks/phase15_data/documented-luanti-trailing-split-v4.json";
import sdlScissor from "../../../benchmarks/reports/phase15-documented-sdl-scissor-edges-v3.json";
import sdlScissorSource from "../../../benchmarks/phase15_data/documented-sdl-scissor-edges-v3.json";
import dartMoreLcm from "../../../benchmarks/reports/phase15-documented-dart-more-lcm-v3.json";
import dartMoreLcmSource from "../../../benchmarks/phase15_data/documented-dart-more-lcm-v3.json";
import mathjsSparseGcd from "../../../benchmarks/reports/phase15-documented-mathjs-sparse-gcd-v3.json";
import mathjsSparseGcdSource from "../../../benchmarks/phase15_data/documented-mathjs-sparse-gcd-v3.json";
import pandasYearRange from "../../../benchmarks/reports/phase15-documented-pandas-year-range-v3.json";
import pandasYearRangeSource from "../../../benchmarks/phase15_data/documented-pandas-year-range-v3.json";
import juliaMod1 from "../../../benchmarks/reports/phase15-documented-julia-mod1-v3.json";
import juliaMod1Source from "../../../benchmarks/phase15_data/documented-julia-mod1-v3.json";
import phaserSelection from "../../../benchmarks/reports/phase15-documented-phaser-zero-selection-v4.json";
import phaserSelectionSource from "../../../benchmarks/phase15_data/documented-phaser-zero-selection-v4.json";
import ricciParity from "../../../benchmarks/reports/phase15-documented-ricci-signed-parity-v4.json";
import ricciParitySource from "../../../benchmarks/phase15_data/documented-ricci-signed-parity-v4.json";
import itertoolsPad from "../../../benchmarks/reports/phase15-documented-itertools-pad-v4.json";
import itertoolsPadSource from "../../../benchmarks/phase15_data/documented-itertools-pad-v4.json";
import goBinomial from "../../../benchmarks/reports/phase15-documented-go-binomial-v3.json";
import goBinomialSource from "../../../benchmarks/phase15_data/documented-go-binomial-v3.json";
import signedFraction from "../../../benchmarks/reports/phase15-documented-commons-numbers-fraction-v3.json";
import signedFractionSource from "../../../benchmarks/phase15_data/documented-commons-numbers-fraction-v3.json";
import negativeSlice from "../../../benchmarks/reports/phase15-documented-llama-cpp-slice-v3.json";
import negativeSliceSource from "../../../benchmarks/phase15_data/documented-llama-cpp-slice-v3.json";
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
  tickDifference: {report:tickDifference, source:tickDifferenceSource, id:"micropython-tick-difference"},
  median: {report:median, source:medianSource, id:"cyberchef-median"},
  cpythonTier: {report:cpythonTier, source:cpythonTierSource, id:"cpython-tier"},
  rayBisect: {report:rayBisect, source:rayBisectSource, id:"ray-bisect"},
  quteTab: {report:quteTab, source:quteTabSource, id:"qutebrowser-tab-parity"},
  petgraphBound: {report:petgraphBound, source:petgraphBoundSource, id:"petgraph-node-bound"},
  htopUid: {report:htopUid, source:htopUidSource, id:"htop-uid-width"},
  mplGlyph: {report:mplGlyph, source:mplGlyphSource, id:"matplotlib-terminal-glyph"},
  gncQuarter: {report:gncQuarter, source:gncQuarterSource, id:"gnucash-fiscal-quarter"},
  daskLookback: {report:daskLookback, source:daskLookbackSource, id:"dask-rolling-lookback"},
  threeKeyframe: {report:threeKeyframe, source:threeKeyframeSource, id:"three-keyframe-origin"},
  ttdSnow: {report:ttdSnow, source:ttdSnowSource, id:"openttd-road-snow"},
  processingLines: {report:processingLines, source:processingLinesSource, id:"processing-stack-lines"},
  narwhalsDuration: {report:narwhalsDuration, source:narwhalsDurationSource, id:"narwhals-duration-seconds"},
  gtestShard: {report:gtestShard, source:gtestShardSource, id:"googletest-shard-display"},
  tennisRound: {report:tennisRound, source:tennisRoundSource, id:"tennis-round-robin"},
  luantiSplit: {report:luantiSplit, source:luantiSplitSource, id:"luanti-trailing-split"},
  sdlScissor: {report:sdlScissor, source:sdlScissorSource, id:"sdl-scissor"},
  dartMoreLcm: {report:dartMoreLcm, source:dartMoreLcmSource, id:"dart-more-lcm"},
  mathjsSparseGcd: {report:mathjsSparseGcd, source:mathjsSparseGcdSource, id:"mathjs-sparse-gcd"},
  pandasYearRange: {report:pandasYearRange, source:pandasYearRangeSource, id:"pandas-year-range"},
  juliaMod1: {report:juliaMod1, source:juliaMod1Source, id:"julia-mod1"},
  phaserSelection: {report:phaserSelection, source:phaserSelectionSource, id:"phaser-zero-selection"},
  ricciParity: {report:ricciParity, source:ricciParitySource, id:"ricci-signed-parity"},
  itertoolsPad: {report:itertoolsPad, source:itertoolsPadSource, id:"itertools-pad"},
  goBinomial: {report:goBinomial, source:goBinomialSource, id:"go-binomial"},
  signedFraction: {report:signedFraction, source:signedFractionSource, id:"commons-numbers-signed-fraction"},
  negativeSlice: {report:negativeSlice, source:negativeSliceSource, id:"llama-cpp-negative-slice"},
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
const loadDevelopment = {
  development: () => import("../../../benchmarks/reports/phase15-semantic-development-v2.json").then(module=>module.default),
  contractualDevelopment: () => import("../../../benchmarks/reports/phase15-contractual-development-v3.json").then(module=>module.default),
};
type DevelopmentDataset=keyof typeof loadDevelopment;
type DevelopmentReport=Awaited<ReturnType<(typeof loadDevelopment)[DevelopmentDataset]>>;

function developmentData(report:DevelopmentReport, mode:string):Row[] {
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
    actual:row.cohort==="correct-controls" || row.cohort==="matched-control" ? PASS : "DIFFERS_FROM_DOCUMENTED_REFERENCE",
    any:score.pool_recall,top:score.top1,exact:score.pool_exact,generated:score.emitted>0,supplied:score.any_supplied,
    coverage:"semantic_status" in row && name==="semantic-v2" ? row.semantic_status :
      "experimental_status" in row && name==="bounded-v4" ? row.experimental_status :
      "status" in row ? Object.entries(row.status).find(([profile])=>profile===name)?.[1] : undefined,
    entry:source.entry,source:row.cohort==="correct-controls" || row.cohort==="matched-control" ? source.reference : source.source,
  })));
}
function measures(rows:Row[]) {
  const counts={cases:rows.length,faults:0,behavior:0,top:0,exact:0,supplied:0,proposed:0,controls:0,falseAlerts:0,abstain:0};
  for (const row of rows) {
    if (!row.generated) counts.abstain++;
    if (row.actual===PASS) {
      counts.controls++;
      if (row.generated) counts.falseAlerts++;
      continue;
    }
    counts.faults++;
    if (row.any) counts.behavior++;
    if (row.top) counts.top++;
    if (row.exact) counts.exact++;
    if (row.supplied) counts.supplied++;
    if (row.generated) counts.proposed++;
  }
  return counts;
}
const ratio=(a:number,b:number)=>b ? `${a}/${b}` : "Unavailable";
const displayName=(key:string)=>/^\d+$/.test(key)?"Profile "+key:key.replaceAll("-"," ");
const reportNames={
  historical:"phase13-static-v1.json",diagnostic:"phase15-external-diagnostic-v1.json",documented:"phase15-documented-pilot-v1.json",
  development:"phase15-semantic-development-v2.json",contractualDevelopment:"phase15-contractual-development-v3.json",
  extension:"phase15-documented-extension-v2.json",primeCache:"phase15-documented-prime-cache-v2.json",
  bitWidth:"phase15-documented-bit-width-v2.json",tickDifference:"phase15-documented-tick-difference-v3.json",
  cpythonTier:"phase15-documented-cpython-tier-thresholds-v2.json",
  rayBisect:"phase15-documented-ray-bisect-indices-v3.json",
  quteTab:"phase15-documented-qutebrowser-tab-parity-v3.json",
  petgraphBound:"phase15-documented-petgraph-node-bound-v3.json",
  htopUid:"phase15-documented-htop-uid-width-v3.json",
  mplGlyph:"phase15-documented-matplotlib-terminal-glyph-v3.json",
  gncQuarter:"phase15-documented-gnucash-fiscal-quarter-v3.json",
  daskLookback:"phase15-documented-dask-rolling-lookback-v3.json",
  threeKeyframe:"phase15-documented-three-keyframe-origin-v3.json",
  ttdSnow:"phase15-documented-openttd-road-snow-v3.json",
  processingLines:"phase15-documented-processing-stack-lines-v3.json",
  narwhalsDuration:"phase15-documented-narwhals-duration-seconds-v2.json",
  gtestShard:"phase15-documented-googletest-shard-display-v2.json",
  tennisRound:"phase15-documented-tennis-round-robin-v4.json",
  luantiSplit:"phase15-documented-luanti-trailing-split-v4.json",
  sdlScissor:"phase15-documented-sdl-scissor-edges-v3.json",
  dartMoreLcm:"phase15-documented-dart-more-lcm-v3.json",
  mathjsSparseGcd:"phase15-documented-mathjs-sparse-gcd-v3.json",
  pandasYearRange:"phase15-documented-pandas-year-range-v3.json",
  juliaMod1:"phase15-documented-julia-mod1-v3.json",
  phaserSelection:"phase15-documented-phaser-zero-selection-v4.json",
  ricciParity:"phase15-documented-ricci-signed-parity-v4.json",
  itertoolsPad:"phase15-documented-itertools-pad-v4.json",
  goBinomial:"phase15-documented-go-binomial-v3.json",
  signedFraction:"phase15-documented-commons-numbers-fraction-v3.json",
  median:"phase15-documented-cyberchef-median-v3.json",negativeSlice:"phase15-documented-llama-cpp-slice-v3.json",
};
type Summary=ReturnType<typeof measures>;
type Counter=keyof Summary;
type ChartSeries={label:string;metric:Counter;basis:Counter};
const chartMetrics = {
  behavior:[{label:"Candidate recall",metric:"behavior",basis:"faults"}],
  top:[{label:"Top-ranked recovery",metric:"top",basis:"faults"}],
  exact:[{label:"Exact reference match",metric:"exact",basis:"faults"}],
  agreement:[{label:"Behavioral recovery",metric:"behavior",basis:"faults"},
    {label:"Exact reference match",metric:"exact",basis:"faults"}],
  precisionRecall:[{label:"Top-ranked precision",metric:"top",basis:"proposed"},
    {label:"Candidate recall",metric:"behavior",basis:"faults"}],
  alerts:[{label:"Control alerts",metric:"falseAlerts",basis:"controls"}],
  abstention:[{label:"Cases without a suggestion",metric:"abstain",basis:"cases"}],
} satisfies Record<string,ChartSeries[]>;
const phase12Components=["logical","initialization","coordinate"] as const;
const phase12Variants=["state",...phase12Components,"12"] as const;

function AblationScore({hits,total}: {hits:number;total:number}) {
  return <><span>{ratio(hits,total)}</span>{total>0 && <meter aria-label={`${hits} of ${total} cases`} value={hits} max={total}/>}</>;
}

const FinalBenchmarkReports = lazy(() => import("./FinalBenchmarkReports").then(module => ({default: module.FinalBenchmarkReports})));

export function ResearchDashboard({onLoad}: {onLoad:(lesson:Lesson)=>void}) {
  const [showFinal,setShowFinal]=useState(false);
  const [dataset,setDataset]=useState<"historical"|"diagnostic"|"documented"|DevelopmentDataset|keyof typeof extensions>("historical");
  const [mode,setMode]=useState("examples");
  const [family,setFamily]=useState("");
  const [cohort,setCohort]=useState("");
  const [profile,setProfile]=useState("");
  const [failure,setFailure]=useState("");
  const [metric,setMetric]=useState<keyof typeof chartMetrics>("behavior");
  const [chartGrouping,setChartGrouping]=useState<"profile"|"family">("profile");
  const [exportState,setExportState]=useState("");
  const chart=useRef<SVGSVGElement>(null);
  const [reports,setReports]=useState<Partial<Record<DevelopmentDataset,DevelopmentReport>>>({});
  const [loadFailure,setLoadFailure]=useState<DevelopmentDataset>();
  const developmentDataset=dataset==="development" || dataset==="contractualDevelopment" ? dataset : null;
  const prepared=developmentDataset ? reports[developmentDataset] : undefined;
  const loading=Boolean(developmentDataset && !prepared);
  useEffect(()=>{
    if (!developmentDataset || prepared) return;
    let current=true;
    void loadDevelopment[developmentDataset]().then(report=>{
      if (current) setReports(previous=>({...previous,[developmentDataset]:report}));
    },()=>{
      if (current) setLoadFailure(developmentDataset);
    });
    return ()=>{current=false;};
  },[developmentDataset,prepared]);
  const rows=useMemo(()=>{
    if (dataset==="historical") return historicalData();
    if (dataset==="development" || dataset==="contractualDevelopment") return prepared ? developmentData(prepared,mode) : [];
    if (dataset==="diagnostic" || dataset==="documented") return phase15Data(dataset,mode);
    return extensionData(dataset,mode);
  },[dataset,mode,prepared]);
  const visible=useMemo(()=>rows.filter(row=>(!family || row.family===family) && (!cohort || row.cohort===cohort)
    && (!profile || row.name===profile)),[rows,family,cohort,profile]);
  const profiles=useMemo(()=>[...new Set(rows.map(row=>row.name))],[rows]);
  const summaries=useMemo(()=>profiles.filter(name=>!profile || name===profile)
    .map(name=>({name,...measures(visible.filter(row=>row.name===name))})),[profiles,profile,visible]);
  const series=chartMetrics[metric];
  const groupHeight=22+series.length*25;
  const failures=useMemo(()=>visible.filter(row=>row.actual!==PASS && !row.top),[visible]);
  const inspected=failures.find(row=>`${row.name}/${row.id}`===failure);
  const clearFilters=()=>{setFamily("");setCohort("");setProfile("");setFailure("");setChartGrouping("profile");};
  const chartByFamily=chartGrouping==="family" && Boolean(profile);
  const chartRows=useMemo(()=>chartByFamily ? [...new Set(visible.map(row=>row.family))].map(name=>({
    name,...measures(visible.filter(row=>row.family===name)),
  })) : summaries,[chartByFamily,visible,summaries]);
  async function exportData(kind:"json"|"csv"|"svg"|"png") {
    try {
      const {saveFile,exportGraph}=await import("./graphExport");
      if (kind==="svg" || kind==="png") {
        if (chart.current) await exportGraph(chart.current,kind,"graph",series.map(row=>row.label).join(" / "),"intentforge-benchmark");
      } else {
        const values=kind==="json"?JSON.stringify({dataset,mode,filters:{family,cohort,profile},summaries,rows:visible,
          chart:{metric,grouping:chartByFamily ? "family" : "profile",series,rows:chartRows}},null,2)
          : ["Profile,Rows,Observed faults,Any held-out pass,Top held-out pass,Exact,Positive suggestions,Clean controls,False alerts,Abstentions",
            ...summaries.map(row=>[row.name,row.cases,row.faults,row.behavior,row.top,row.exact,row.proposed,
              row.controls,row.falseAlerts,row.abstain].join(","))].join("\n");
        saveFile(new Blob([values],{type:kind==="json"?"application/json":"text/csv"}),`intentforge-benchmark.${kind}`);
      }
      setExportState("Export prepared.");
    } catch {setExportState("The browser could not export this report.");}
  }
  if (showFinal) return <Suspense fallback={<WorkspaceSkeleton layout="benchmarks" label="Loading final frozen reports…"/>}>
    <FinalBenchmarkReports onBack={()=>setShowFinal(false)}/>
  </Suspense>;
  return <section className="research-dashboard" aria-label="Benchmark dashboard">
    <div className="action-row"><button type="button" onClick={()=>setShowFinal(true)}>Final frozen comparisons</button></div>
    <h3>Benchmark explorer</h3>
    <p>{dataset==="historical" ? "Phase 13 frozen replay. The historical profile IDs share the same cases and supplied examples."
      : dataset==="diagnostic" ? "Externally sourced injected diagnostics. Two cases from one project."
      : dataset==="development" ? "Authored semantic development and selection. These results measure generator recall and ranking within the authored fixtures."
      : dataset==="contractualDevelopment" ? "Authored contractual v3 development and selection. Shared-pool rankings use the same v3 candidate set."
      : dataset==="extension" ? "Documented Guava extension. One defect and one matched correct control. Native and Mini-C versions agree over all 128 ASCII inputs."
      : dataset==="primeCache" ? `Documented SymPy extension. One defect and one matched correct control. Upstream and Mini-C versions agree on ${primeCache.fidelity.cache_and_rank_pairs} cache and rank pairs.`
      : dataset==="bitWidth" ? `Documented Boltons extension. One defect and one matched correct control. Upstream and Mini-C versions agree on ${bitWidth.fidelity.value_and_width_pairs} value and width pairs.`
      : dataset==="tickDifference" ? "Documented MicroPython timer difference. One fresh v3 defect and one matched control. Native and Mini-C versions agree on 324 declared input pairs."
      : dataset==="median" ? `Documented CyberChef median defect. One fresh v3 defect and one matched control. Upstream and Mini-C versions agree on ${median.fidelity.tested_triples} declared integer triples.`
      : dataset==="cpythonTier" ? `Documented CPython tier-up thresholds. One fresh v2 defect and one matched control. Native and Mini-C countdowns agree on ${cpythonTier.fidelity.tested_pairs} declared input pairs.`
      : dataset==="quteTab" ? `Documented qutebrowser tab palette parity. One fresh v3 defect and one matched control. Native and Mini-C behavior agrees on ${quteTab.fidelity.tested_pairs} declared tab selections.`
      : dataset==="petgraphBound" ? `Documented petgraph stable node bounds. One fresh v3 defect and one matched control. Native and Mini-C behavior agrees on ${petgraphBound.fidelity.tested_pairs} declared occupancy inputs.`
      : dataset==="htopUid" ? `Documented htop UID column width. One fresh v3 defect and one matched control. Native and Mini-C behavior agrees on ${htopUid.fidelity.tested_pairs} declared UID inputs.`
      : dataset==="mplGlyph" ? `Documented Matplotlib terminal glyph widths. One fresh v3 defect and one matched control. Native and Mini-C behavior agrees on ${mplGlyph.fidelity.tested_pairs} declared glyph maps.`
      : dataset==="gncQuarter" ? `Documented GnuCash fiscal quarters. One fresh v3 defect and one matched control. Native and Mini-C behavior agrees on ${gncQuarter.fidelity.tested_pairs} declared month inputs.`
      : dataset==="daskLookback" ? `Documented Dask rolling lookback. One fresh v3 defect and one matched control. Native and Mini-C behavior agrees on ${daskLookback.fidelity.tested_pairs} declared partition inputs.`
      : dataset==="threeKeyframe" ? `Documented Three.js first keyframe. One fresh v3 defect and one matched control. Native and Mini-C behavior agrees on ${threeKeyframe.fidelity.tested_pairs} declared track inputs.`
      : dataset==="ttdSnow" ? `Documented OpenTTD road snow. One fresh v3 defect and one matched control. Native and Mini-C behavior agrees on ${ttdSnow.fidelity.tested_pairs} declared terrain inputs.`
      : dataset==="processingLines" ? `Documented Processing diagnostic lines. One fresh v3 defect and one matched control. Native and Mini-C behavior agrees on ${processingLines.fidelity.tested_pairs} declared frame inputs.`
      : dataset==="narwhalsDuration" ? `Documented Narwhals elapsed seconds. Frozen V2 defect and matched control. DuckDB and Mini-C agree on ${narwhalsDuration.fidelity.tested_pairs} declared durations.`
      : dataset==="gtestShard" ? `Documented GoogleTest shard numbering. One separately frozen defect and one matched control. Native and Mini-C outputs agree on ${gtestShard.fidelity.tested_pairs} declared shard inputs.`
      : dataset==="tennisRound" ? `Documented tennis round-robin pairing. Frozen V4 defect and matched control. Native and Mini-C outputs agree on ${tennisRound.fidelity.tested_pairs} declared pairings.`
      : dataset==="luantiSplit" ? `Documented Luanti trailing field. One separately frozen defect and one matched control. Native and Mini-C outputs agree on ${luantiSplit.fidelity.tested_pairs} declared split inputs.`
      : dataset==="sdlScissor" ? `Documented SDL scissor edges. One fresh v3 defect and one matched control. Native and Mini-C edges agree on ${sdlScissor.fidelity.tested_pairs} declared rectangles.`
      : dataset==="rayBisect" ? `Documented Ray bisect index bounds. One fresh v3 defect and one matched control. Native and Mini-C schedules agree on ${rayBisect.fidelity.tested_pairs} declared input pairs.`
      : dataset==="dartMoreLcm" ? `Documented dart-more signed LCM. One fresh v3 defect and one matched control. Native and Mini-C versions agree on ${dartMoreLcm.fidelity.tested_pairs} declared integer pairs.`
      : dataset==="mathjsSparseGcd" ? `Documented mathjs sparse-cell GCD. One fresh v3 defect and one matched control. Upstream and Mini-C versions agree on ${mathjsSparseGcd.fidelity.tested_pairs} declared integer pairs.`
      : dataset==="pandasYearRange" ? `Documented pandas calendar window. One fresh v3 defect and one matched control. Upstream and Mini-C versions agree on ${pandasYearRange.fidelity.tested_triples} declared sorted triples.`
      : dataset==="juliaMod1" ? `Documented Julia signed modulo. One fresh v3 defect and one matched control. Upstream and Mini-C versions agree on ${juliaMod1.fidelity.tested_pairs} declared integer pairs.`
      : dataset==="phaserSelection" ? `Documented Phaser zero selection. One fresh v4 defect and one matched control. Native and Mini-C selections agree on ${phaserSelection.fidelity.tested_pairs} declared inputs.`
      : dataset==="ricciParity" ? `Documented SecondOrderRicci signed parity. One separately frozen v4 defect and one matched control. Native and Mini-C versions agree on ${ricciParity.fidelity.tested_pairs} declared integers.`
      : dataset==="itertoolsPad" ? `Documented Rust itertools padding defect. One separately frozen v4 defect and one matched control. Upstream and Mini-C versions agree on ${itertoolsPad.fidelity.tested_pairs} declared integer pairs.`
      : dataset==="goBinomial" ? `Documented Go binomial lower bound. One fresh v3 defect and one matched control. Upstream and Mini-C versions agree on ${goBinomial.fidelity.tested_pairs} declared integer pairs.`
      : dataset==="signedFraction" ? `Documented Apache Commons Numbers signed fraction order. One fresh v3 defect and one matched control. Upstream and Mini-C versions agree on ${signedFraction.fidelity.tested_triples} declared integer triples.`
      : dataset==="negativeSlice" ? `Documented llama.cpp negative slice bounds. One fresh v3 defect and one matched control. Upstream and Mini-C versions agree on ${negativeSlice.fidelity.tested_triples} declared integer triples.`
      : "Documented pilot. Two defects from two unrelated projects. The sample and diversity requirements for promotion remain unmet."}</p>
    <dl className="benchmark-print-context">
      <dt>Frozen report</dt><dd><code>{reportNames[dataset]}</code></dd>
      <dt>Evidence</dt><dd>{dataset==="historical" ? "Frozen supplied and held-out replay" : mode.replaceAll("_"," ")}</dd>
      <dt>Cohort</dt><dd>{cohort || "All cohorts"}</dd><dt>Defect family</dt><dd>{family || "All families"}</dd>
      <dt>Profiles</dt><dd>{profile ? displayName(profile) : profiles.map(displayName).join(", ")}</dd>
    </dl>
    <div className="dashboard-controls action-row">
      <label>Dataset <select aria-label="Benchmark dataset" value={dataset} onChange={event=>{setDataset(event.target.value as typeof dataset);setMode("examples");clearFilters();}}>
        <option value="historical">Phase 13 frozen replay</option><option value="diagnostic">Phase 15 external diagnostics</option>
        <option value="documented">Phase 15 documented pilot</option><option value="development">Phase 15 authored development</option>
        <option value="contractualDevelopment">Contractual v3 authored development</option>
        <option value="extension">Phase 15 documented Guava extension</option>
        <option value="primeCache">Phase 15 documented SymPy extension</option>
        <option value="bitWidth">Phase 15 documented Boltons extension</option>
        <option value="tickDifference">Phase 15 documented MicroPython timer</option>
        <option value="median">Phase 15 documented CyberChef median</option>
        <option value="negativeSlice">Phase 15 documented negative slice</option>
        <option value="signedFraction">Phase 15 documented signed fraction</option>
        <option value="goBinomial">Phase 15 documented Go binomial</option>
        <option value="juliaMod1">Phase 15 documented Julia signed modulo</option>
        <option value="cpythonTier">Phase 15 documented CPython tier-up thresholds</option>
        <option value="rayBisect">Phase 15 documented Ray bisect indices</option>
        <option value="quteTab">Phase 15 documented qutebrowser tab palette parity</option>
        <option value="petgraphBound">Phase 15 documented petgraph stable node bounds</option>
        <option value="htopUid">Phase 15 documented htop UID column width</option>
        <option value="mplGlyph">Phase 15 documented Matplotlib terminal glyph widths</option>
        <option value="gncQuarter">Phase 15 documented GnuCash fiscal quarters</option>
        <option value="daskLookback">Phase 15 documented Dask rolling lookback</option>
        <option value="threeKeyframe">Phase 15 documented Three.js first keyframe</option>
        <option value="ttdSnow">Phase 15 documented OpenTTD road snow</option>
        <option value="processingLines">Phase 15 documented Processing diagnostic lines</option>
        <option value="narwhalsDuration">Phase 15 documented Narwhals elapsed seconds</option>
        <option value="gtestShard">Phase 15 documented GoogleTest shard numbering</option>
        <option value="tennisRound">Phase 15 documented tennis round-robin pairing</option>
        <option value="luantiSplit">Phase 15 documented Luanti trailing field</option>
        <option value="sdlScissor">Phase 15 documented SDL scissor edges</option>
        <option value="dartMoreLcm">Phase 15 documented dart-more signed LCM</option>
        <option value="mathjsSparseGcd">Phase 15 documented mathjs sparse-cell GCD</option>
        <option value="pandasYearRange">Phase 15 documented pandas calendar window</option>
        <option value="phaserSelection">Phase 15 documented Phaser zero selection</option>
        <option value="ricciParity">Phase 15 documented SecondOrderRicci signed parity</option>
        <option value="itertoolsPad">Bounded v4 documented iterator padding</option></select></label>
      {dataset!=="historical" && <label>Evidence mode <select aria-label="Benchmark evidence mode" value={mode}
        onChange={event=>{setMode(event.target.value);clearFilters();}}>
        <option value="examples">Supplied examples</option><option value="code_only">Code only</option>
        {dataset==="documented" && <option value="explicit">Explicit contract</option>}</select></label>}
      {!loading && <>
      <label>Cohort <select aria-label="Benchmark cohort" value={cohort} onChange={event=>setCohort(event.target.value)}>
        <option value="">All cohorts</option>{[...new Set(rows.map(row=>row.cohort))].map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Defect family <select aria-label="Defect family" value={family} onChange={event=>setFamily(event.target.value)}>
        <option value="">All families</option>{[...new Set(rows.map(row=>row.family))].map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Profile <select aria-label="Benchmark profile" value={profile} onChange={event=>{
        setProfile(event.target.value);if (!event.target.value) setChartGrouping("profile");
      }}>
        <option value="">Compare profiles</option>{profiles.map(value=><option key={value} value={value}>{displayName(value)}</option>)}</select></label>
      </>}
    </div>
    {loading ? loadFailure===dataset ? <p role="alert">This frozen benchmark report is unavailable. You can select a different dataset.</p>
      : <WorkspaceSkeleton layout="benchmarks" label="Loading frozen benchmark report…"/> : <>
    <label>Chart metric <select aria-label="Chart metric" value={metric} onChange={event=>setMetric(event.target.value as typeof metric)}>
      <option value="behavior">Any held-out pass</option><option value="top">Top-ranked held-out pass</option><option value="exact">Exact reference match</option>
      <option value="agreement">Exact and behavioral recovery</option><option value="precisionRecall">Precision and recall</option>
      <option value="alerts">Control alerts</option><option value="abstention">Abstentions</option>
    </select></label>
    {profile && <label>Chart grouping <select value={chartGrouping} onChange={event=>setChartGrouping(event.target.value as typeof chartGrouping)}>
      <option value="profile">Selected profile</option><option value="family">Defect family</option>
    </select></label>}
    <svg ref={chart} className="benchmark-chart" role="img" aria-label="Behavioral benchmark chart" aria-describedby="benchmark-series"
      viewBox={`0 0 600 ${20+chartRows.length*groupHeight}`}>
      {chartRows.map((row,index)=>{
        const y=22+index*groupHeight;
        return <g key={row.name}><text x="12" y={y}>{chartByFamily ? row.name : displayName(row.name)}</text>
          {series.map(({label,metric,basis},i)=>{
            const top=y+7+i*25,value=row[metric],total=row[basis];
            return <g key={i}>
              <title>{displayName(row.name)} · {label} · {ratio(value,total)}</title>
              <text x="20" y={top+14}>{label}</text>
              <rect className="benchmark-track" x="248" y={top} width="252" height="18" rx="4"/>
              <rect className="benchmark-bar" data-series={i} x="248" y={top} width={total ? value/total*252 : 0} height="18" rx="4"/>
              <text x="511" y={top+14}>{ratio(value,total)}</text>
            </g>;
          })}
        </g>;
      })}
    </svg>
    <p id="benchmark-series">{series.map(row=>row.label).join(" and ")}. Exact values and denominators appear in the {chartByFamily ? "defect family" : "benchmark metrics"} table.</p>
    {chartByFamily && <div className="table-scroll" role="region" aria-label="Scrollable defect family metrics" tabIndex={0}>
      <table aria-label="Defect family metrics"><thead><tr><th>Defect family</th>
        {series.map(row=><th key={row.label}>{row.label}</th>)}</tr></thead>
        <tbody>{chartRows.map(row=><tr key={row.name}><th scope="row">{row.name}</th>
          {series.map(({label,metric,basis})=><td key={label}>{ratio(row[metric],row[basis])}</td>)}</tr>)}</tbody>
      </table>
    </div>}
    <div className="table-scroll" role="region" aria-label="Scrollable benchmark metrics" tabIndex={0}><table aria-label="Benchmark metrics">
      <thead><tr><th>Profile</th><th>Exact</th><th>Held-out recall</th><th>Top-ranked precision</th><th>Supplied agreement</th>
        <th>Control suggestions</th><th>Abstentions</th></tr></thead><tbody>
        {summaries.map(row=><tr key={row.name}><th>{displayName(row.name)}</th><td>{ratio(row.exact,row.faults)}</td>
          <td>{ratio(row.behavior,row.faults)}</td><td>{ratio(row.top,row.proposed)}</td><td>{ratio(row.supplied,row.faults)}</td>
          <td>{ratio(row.falseAlerts,row.controls)}</td><td>{ratio(row.abstain,row.cases)}</td></tr>)}
      </tbody></table></div>
    <p>Precision is the share of proposed fault cases whose top candidate passed held-out tests. Control suggestions include static alternatives surfaced on already matching sources. A missing denominator is shown as unavailable.</p>
    </>}
    <details hidden={loading}><summary>Ablation comparison</summary>
      {dataset==="historical" ? <>
        <p>Frozen Phase 12 documented defects. Each variant uses the same cases with state analysis enabled.</p>
        <div className="table-scroll" role="region" aria-label="Scrollable Phase 12 ablations" tabIndex={0}>
          <table aria-label="Phase 12 ablations"><thead><tr><th>Variant</th><th>Enabled beyond state</th>
            <th>Disabled</th><th>Held-out recovery</th><th>Exact</th></tr></thead>
            <tbody>{phase12Variants.map(value=>{
              const report=phase12.profiles[value].metrics["adapted-real-defect"];
              const enabled=phase12Components.filter(component=>value==="12" || component===value);
              const disabled=phase12Components.filter(component=>!enabled.includes(component));
              return <tr key={value}><th scope="row">{value==="12"?"Combined":value==="state"?"State only":value}</th>
                <td>{enabled.join(", ") || "None"}</td><td>{disabled.join(", ") || "None"}</td>
                <td><AblationScore hits={report.behavioral.hits} total={report.behavioral.total}/></td>
                <td>{ratio(report.exact.hits,report.exact.total)}</td></tr>;
            })}</tbody>
          </table>
        </div>
      </> : dataset==="contractualDevelopment" ? <>
        <p>The contractual v3 comparisons below use the selected authored cases. The single-site variant changes the candidate pool. The feature ablation uses the full v3 pool.</p>
        <div className="table-scroll" role="region" aria-label="Scrollable v3 ablations" tabIndex={0}>
          <table aria-label="Contractual v3 ablations"><thead><tr><th>Comparison</th><th>Configuration</th>
            <th>Candidate recall</th><th>Top-ranked recovery</th></tr></thead>
            <tbody>{summaries.filter(row=>["contractual-v3","v3-single","v3-logistic","v3-logistic-without-semantic-context"].includes(row.name)).map(row=>
              <tr key={row.name}><th scope="row">{displayName(row.name)}</th>
                <td>{row.name==="v3-single"?"Single-site search":row.name==="v3-logistic-without-semantic-context"?
                  "Logistic order without semantic context features":row.name==="v3-logistic"?"Logistic order with semantic context features":"Deterministic full search"}</td>
                <td><AblationScore hits={row.behavior} total={row.faults}/></td><td>{ratio(row.top,row.faults)}</td></tr>)}</tbody>
          </table>
        </div>
      </> : summaries.some(row=>row.name.startsWith("finite-") || ["semantic-single","arithmetic-v1"].includes(row.name)) ?
        <ul>{summaries.filter(row=>row.name.startsWith("finite-") || ["semantic-single","arithmetic-v1"].includes(row.name))
          .map(row=><li key={row.name}>{displayName(row.name)} · {ratio(row.behavior,row.faults)} held-out</li>)}</ul>
        : <p>No ablation runs are available for these filters.</p>}
    </details>
    {!loading && <>
    <label>Inspect failed case <select aria-label="Inspect failed case" value={inspected ? failure : ""} onChange={event=>setFailure(event.target.value)}>
      <option value="">Choose a case</option>{failures.map(row=><option value={`${row.name}/${row.id}`} key={`${row.name}/${row.id}`}>
        {row.id} · {displayName(row.name)}</option>)}</select></label>
    {inspected && <section className="evidence-inspector"><h4>{inspected.id}</h4><p>{inspected.family} · {inspected.actual}</p>
      <p>{inspected.any ? "A lower-ranked candidate passed held-out tests" : inspected.generated ?
        "No candidate passed the required evidence checks" : "No candidate emitted"}</p>
      {inspected.coverage==="unsupported_domain" && <p>The frozen semantic profile does not support this program structure.</p>}
      {inspected.coverage==="analysis_limited" && <p>The frozen profile reached a bounded analysis limit.</p>}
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
    </>}
  </section>;
}
