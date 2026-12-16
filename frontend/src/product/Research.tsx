import { WorkspaceSkeleton } from "./WorkspaceSkeleton";
import { CopyControl, ExperimentProfileSelect, Splitter, type WorkspaceSize } from "./WorkspaceControls";
import { Link } from "./routes";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { CaretRight, ChartBar, ChartLine, CirclesThreePlus, Flask, GitBranch, Graph, ListChecks, Play, Stack, TreeStructure } from "@phosphor-icons/react";
import { Evidence } from "../components/BehaviorDemo";
import type { VerificationResponse } from "../components/InteractiveBehavior";
import { ASTView } from "../components/ASTView";
import { SymbolTableView } from "../components/SymbolTableView";
import { SemanticStateEvidence } from "../components/SemanticStateEvidence";
import { analyzeIntention, inspectProgram } from "../services/api";
import type { AnalysisResponse, IntentionResponse, SourceSpan } from "../types/compiler";
import { FlowDiagram, initialGraphView, type GraphState } from "./Graph";
import type { Lesson } from "./Examples";
import { editorSpan, type ExperimentProfile, type ProgramEvidence } from "../types/intelligence";
import { ArrayInitialization, ArrayReadPreconditions, LogicalArrayRegions, ProgramDependencies } from "./ProgramDependencies";
import type { Cursor, RuntimeSpan } from "./ExecutionPlayback";
const IntentionEvidence = lazy(()=>import("./IntentionEvidence").then(module=>({default:module.IntentionEvidence})));
const ExperimentEvidence = lazy(()=>import("./IntentionEvidence").then(module=>({default:module.ExperimentEvidence})));
const ProgramEvidenceGraph = lazy(()=>import("./ProgramEvidenceGraph").then(module=>({default:module.ProgramEvidenceGraph})));
const ResearchDashboard = lazy(()=>import("./ResearchDashboard").then(module=>({default:module.ResearchDashboard})));
const ExecutionPlayback = lazy(()=>import("./ExecutionPlayback").then(module=>({default:module.ExecutionPlayback})));
import { INTENTFORGE_ENGINE, type ExampleCase } from "./Intention";
import frozen from "../../../benchmarks/reports/phase13-static-v1.json";
import ablations from "../../../benchmarks/reports/phase12-static-v1.json";

const engines = [2,3,4,5,55,6,65,7,75,8,85,9,95,10,105,11,115,12,13] as const;
const engineName = (value: number) => value === 2 ? "Phase 2.5" : value === 3 ? "ML v3" : value === 4 ? "Phase 3.5"
  : value === 105 || value === 115 || (value >= 55 && value < 100) ? `Phase ${value / 10}` : `Phase ${value}`;
const sections = ["Control-flow graph","AST","Program State","Dataflow","Program Relationships","Candidate Evidence","Verification Results","Benchmarks","Ablation Studies"] as const;
const sectionIcons = [GitBranch, TreeStructure, Stack, Graph, CirclesThreePlus, Flask, ListChecks, ChartBar, ChartLine] as const;
const versions = ["13","12","115","11","105"] as const;
const ratio = (m: {hits:number;total:number}) => `${m.hits} / ${m.total}`;
const current = frozen.profiles["13"].metrics;

function ResultBar({ metric }: { metric:{ hits:number; total:number } }) {
  return <span className="research-result-value">{ratio(metric)}
    <span aria-hidden="true" className="result-bar"><i style={{"--fraction":metric.total?metric.hits/metric.total:0} as React.CSSProperties}/></span>
  </span>;
}

type ProgramFunction = NonNullable<IntentionResponse["program_analysis"]>["functions"][number];
function Relationships({ functions, selected, onSelect }: {
  functions: ProgramFunction[]; selected: string; onSelect: (name:string)=>void;
}) {
  const active=functions.find(fn=>fn.name===selected);
  if(!active) return null;
  const callers=functions.filter(fn=>fn.calls.includes(active.name));
  const hasFunction=(name:string)=>functions.some(fn=>fn.name===name);
  return <div className="relationships enter" key={active.name} aria-label="Direct function relationships">
    <div><h4>Called by</h4>{callers.length ? callers.map(fn=><button key={fn.name} type="button" onClick={()=>onSelect(fn.name)}>{fn.name} →</button>)
      : <p>No recorded callers.</p>}</div>
    <div><h4>Selected function</h4><strong>{active.name}</strong><p><code>{active.parameters.map(param=>`${param.type} ${param.name}`).join(", ") || "()"} → {active.return_type}</code></p></div>
    <div><h4>Calls</h4>{active.calls.length ? active.calls.map(name=>hasFunction(name)?
      <button key={name} type="button" onClick={()=>onSelect(name)}>→ {name}</button>:<p key={name}>→ {name} · no summary</p>) : <p>No recorded calls.</p>}</div>
  </div>;
}

export function Benchmarks({ detailed = false }: { detailed?: boolean }) {
  const real = current["adapted-real-defect"];
  const authored = current["authored-injected"];
  return <>
    <section className="paper-card recorded-results"><h2><ChartBar /> Benchmark Results</h2><p>Frozen documented adaptations · guided unless labeled</p>
      <div className="bench-metrics">{[
        ["Behavioral recovery",ratio(real.behavioral)], ["Exact recovery",ratio(real.exact)],
        ["Code-only recovery",`${real.code_only_behavioral.hits + authored.code_only_behavioral.hits} / ${real.code_only_behavioral.total + authored.code_only_behavioral.total}`],
      ].map(([label,value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
      {detailed && <><p>Code-only includes documented and authored faults. Authored guided recovery {ratio(authored.behavioral)}.</p>
        <p>Archived diagnostic recovery {frozen.archive.filter(row => row.candidates.some(c => c.holdout === "MATCHES_SUPPLIED_TESTS")).length} / {frozen.archive.length} behaviorally.</p></>}
    </section>
    <section className="paper-card engine-comparison"><h2><Stack /> Engine Comparison</h2><p>Same documented cohort and supplied examples</p>
      <div className="table-scroll"><table><thead><tr><th>Engine</th><th>Behavioral</th><th>Exact</th></tr></thead><tbody>
        {versions.map((version) => {
          const cases = frozen.profiles[version].metrics["adapted-real-defect"];
          return <tr key={version}><th>{engineName(Number(version))}</th><td><ResultBar metric={cases.behavioral}/></td><td><ResultBar metric={cases.exact}/></td></tr>;
        })}
      </tbody></table></div>
    </section>
  </>;
}

export function ResearchWorkspace({ visible, code, fullC, compiler, program, expected, entry, locate, onCompiler, execution, workerReady, verification, sourceLine, evidenceLayout, onTraceSpan, onLoadCase }: {
  onLoadCase:(lesson:Lesson)=>void; onTraceSpan:(span:RuntimeSpan|undefined)=>void; evidenceLayout:WorkspaceSize; sourceLine?: number; visible: boolean; code: string; fullC: boolean; compiler: AnalysisResponse | null; program: IntentionResponse | null;
  expected: ExampleCase[]; entry: string; locate: (span: SourceSpan) => void;
  onCompiler: () => void; execution: string; workerReady:boolean; verification: VerificationResponse | null;
}) {
  const [section,setSection] = useState<typeof sections[number]>("Control-flow graph");
  const [engine,setEngine] = useState<typeof engines[number]>(INTENTFORGE_ENGINE);
  const [last,setLast] = useState<{code:string; engine:number; entry:string; expected:ExampleCase[]; result:IntentionResponse} | null>(null);
  const [fn,setFn] = useState("");
  const [semantic,setSemantic] = useState<{code:string; evidence:ProgramEvidence}|null>(null);
  const [semanticError,setSemanticError] = useState("");
  const [busy,setBusy] = useState(false);
  const [experiment,setExperiment] = useState(false);
  const [experimentProfile,setExperimentProfile] = useState<ExperimentProfile>("phase15-contractual-v3");
  const [semanticGraph,setSemanticGraph]=useState(false);
  const [error,setError] = useState("");
  const [activeDefinition,setDefinition]=useState<number | null>(null);
  const [graphState,setGraphState]=useState<{key:string; state:GraphState} | null>(null);
  const [cursor,setCursor]=useState<Cursor|null>(null);
  const tabsRef=useRef<HTMLDivElement>(null);
  const followTrace=useCallback((cursor:Cursor|null)=>{
    setCursor(cursor);
    onTraceSpan(cursor?.span ?? undefined);
  },[onTraceSpan]);
  const request = useRef<AbortController | null>(null);
  useEffect(() => { request.current?.abort(); setBusy(false); setError(""); setFn(""); setDefinition(null); }, [code,fullC,engine,entry,expected]);
  useEffect(() => () => request.current?.abort(), []);
  const result = last?.code === code && last.engine === engine && last.entry === entry && last.expected === expected ? last.result :
    engine === INTENTFORGE_ENGINE ? program : null;
  const functions = result?.program_analysis?.functions ?? [];
  const active = functions.find(row => row.name === (fn || cursor?.activeFunction || entry)) ?? functions[0];
  const graph = active?.cfg;
  const semanticEvidence = semantic?.code===code ? semantic.evidence : undefined;
  const activeEvidence = semanticEvidence?.functions.find(row=>row.name===active?.name);
  const showsSemantic = section==="Dataflow" || section==="Program Relationships" || section==="AST";
  const needsSemantic = showsSemantic || section==="Program State";
  useEffect(()=>{
    if (!visible || !needsSemantic || fullC || !result || semanticEvidence) return;
    const controller = new AbortController();
    setSemanticError("");
    void inspectProgram(code,controller.signal).then(evidence=>{
      if (!controller.signal.aborted) setSemantic({code,evidence});
    }).catch(()=>{ if (!controller.signal.aborted) setSemanticError("Program dependencies are unavailable for this request."); });
    return ()=>controller.abort();
  },[visible,needsSemantic,fullC,result,semanticEvidence,code]);
  const graphKey=JSON.stringify([code,engine,active?.name]);
  const trace=verification?.original ?? null;
  const traceEvents = cursor?.frames.filter(item=>item.frame?.function === active?.name) ?? [];
  const visitedBlocks = new Set(traceEvents.flatMap(item=>item.block ? [Number(item.block.split(":").at(-1))] : []));
  const visitedEdges = new Set(traceEvents.flatMap(item=>item.edge ? [item.edge.split(":").slice(2).join(":")] : []));
  const SectionIcon = sectionIcons[sections.indexOf(section)];
  const activeGraphState=graphState?.key===graphKey ? graphState.state : {selected:graph?.entry ?? 0,view:initialGraphView};

  async function inspect() {
    onCompiler();
    if (fullC) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);setError("");
    try {
      const guided = [7,75,8,85,9,95,10,105,11,115,12,13].some(v => v === engine) && entry && expected.length > 0;
      const result = await analyzeIntention(code,guided ? {function:entry,examples:expected} : null,
        guided ? "examples" : "code_only",controller.signal,engine,undefined,true,experiment && engine===13 && experimentProfile);
      if (!controller.signal.aborted) setLast({code,engine,entry,expected,result});
    } catch (failure) {
      if (!controller.signal.aborted) setError((failure as Error).message);
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  if (!visible) return null;
  return <>
    <div className="paper-card research-controls">
      <div className="research-tab-strip"><div ref={tabsRef} className="research-sections" role="group" aria-label="Research sections" onKeyDown={event=>{
        const current=event.currentTarget;
        const buttons=Array.from(current.querySelectorAll("button"));
        const index=buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next=event.key==="Home"?0:event.key==="End"?buttons.length-1:
          event.key==="ArrowLeft"?index-1:event.key==="ArrowRight"?index+1:-1;
        if (next<0 || next>=buttons.length) return;
        event.preventDefault();
        buttons[next].focus();
      }}>
        {sections.map((item,index) => {
          const Icon = sectionIcons[index];
          return <button key={item} type="button" aria-pressed={section===item}
            onClick={event => {
              setSection(item);setSemanticGraph(false);
              event.currentTarget.scrollIntoView({block:"nearest",inline:"nearest"});
            }}><Icon size={16} aria-hidden="true"/>{item}</button>;
        })}
      </div><button type="button" className="research-scroll" aria-label="Scroll research sections" title="Show more research sections"
        onClick={()=>{
          const strip=tabsRef.current;
          if (!strip) return;
          const remaining=strip.scrollWidth-strip.clientWidth-strip.scrollLeft;
          strip.scrollBy({left:remaining<3?-strip.scrollWidth:strip.clientWidth*.65,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
        }}><CaretRight size={14}/></button></div>
      <div className="research-run"><label>Engine <select value={engine} onChange={event => setEngine(Number(event.target.value) as typeof engine)}>
        {engines.map(value => <option key={value} value={value}>{engineName(value)}{value === 13 ? " · current" : ""}</option>)}</select></label>
      <button type="button" className="primary" disabled={busy} onClick={() => void inspect()}><Play size={14} weight="fill" aria-hidden="true"/>{busy ? "Analyzing…" : "Run Research Analysis"}</button></div>
    </div>
    <div className="research-center paper-card"><h2><SectionIcon /> {section === "Control-flow graph" ? "Control-Flow Graph (CFG)" : section}</h2>
      {error && <p role="alert" className="p14-error">{error}</p>}
      {busy && (result ? <p role="status">Collecting evidence…</p>
        : <WorkspaceSkeleton layout="research" label="Collecting evidence…"/>)}
      {result?.program_analysis?.status === "ANALYSIS_LIMITED" && <p>Analysis reached a work or source limit. Completed evidence appears below.</p>}
      <div className="research-content enter" key={section} data-section={section}>
      {section === "Control-flow graph" && <>
        {functions.length > 1 && <label>Graph function<select value={active?.name} onChange={e => setFn(e.target.value)}>
          {functions.map(row => <option key={row.name}>{row.name}</option>)}</select></label>}
        {graph ? <>
          <FlowDiagram key={graphKey} graph={graph} code={code} onLocate={locate} line={sourceLine} traceBlock={active?.name===cursor?.activeFunction ? cursor?.block : undefined}
            visitedBlocks={visitedBlocks} visitedEdges={visitedEdges}
            state={activeGraphState} onState={state=>setGraphState({key:graphKey,state})}/>

        </>
          : !busy && <div className="workspace-empty"><GitBranch size={26} aria-hidden="true"/><p>{fullC ? "Control-flow graphs are available for Mini-C." : result && !result.compiler_valid ? "Compiler errors prevent graph construction."
            : result ? "This profile or source did not return a graph." : "Run research analysis to build a graph for the current source."}</p></div>}
        {trace?.execution && (trace.execution.trace.length || trace.execution.playback || trace.execution.issue) ?
          <Suspense fallback={<WorkspaceSkeleton layout="execution" label="Loading execution trace…"/>}><ExecutionPlayback
            key={JSON.stringify([trace.program,trace.execution.vectors,trace.execution.playback?.events.length])}
            result={trace} onCursor={followTrace} onLocate={locate}/></Suspense>
          : graph && <p className="trace-empty">No recorded trace. Enable runtime trace in Intention’s Advanced Settings and verify on the local worker.</p>}
      </>}
      {section === "Dataflow" && active && functions.length > 1 && <label>Dataflow function
        <select value={active.name} onChange={event=>{setFn(event.target.value);setDefinition(null);}}>
          {functions.map(row=><option key={row.name}>{row.name}</option>)}
        </select></label>}
      {showsSemantic && semanticEvidence && <details open={semanticGraph} onToggle={event=>setSemanticGraph(event.currentTarget.open)}>
        <summary>{section==="AST" ? "Show syntax hierarchy" : section==="Dataflow" ? "Show dependency graph" : "Show call and argument graph"}</summary>
        {semanticGraph && <Suspense fallback={<p role="status">Loading evidence graph…</p>}><ProgramEvidenceGraph
          key={`${section}/${activeEvidence?.id ?? ""}`} evidence={semanticEvidence} fn={activeEvidence} onLocate={locate} onSelectFunction={setFn}
          mode={section==="AST" ? "ast" : section==="Dataflow" ? "dependency" : "calls"}/></Suspense>}
      </details>}
      {section === "AST" && <ASTView ast={compiler?.ast ?? null} onLocate={locate} />}
      {section === "Program State" && <>
        {active && functions.length>1 && <label>State function <select value={active.name} onChange={event=>setFn(event.target.value)}>
          {functions.map(row=><option key={row.name}>{row.name}</option>)}</select></label>}
        {activeEvidence && semanticEvidence && <>
          <ArrayReadPreconditions evidence={semanticEvidence} fn={activeEvidence} onLocate={locate}/>
          <LogicalArrayRegions evidence={semanticEvidence} fn={activeEvidence} onLocate={locate}/>
          <ArrayInitialization evidence={semanticEvidence} fn={activeEvidence} onLocate={locate}/>
        </>}
        {!!activeEvidence?.loop_invariants?.length && <section aria-label="Proven loop invariants">
          <h3>Proven loop invariants</h3>
          <p>Each latch preserves the starting value modulo the stride. The interval applies when the loop condition becomes false after at least one latch.</p>
          <ul>{activeEvidence.loop_invariants.map(fact=>{
            const header=activeEvidence.blocks.find(block=>block.id===fact.header);
            const name=semanticEvidence?.bindings.find(binding=>binding.id===fact.binding)?.name ?? "Induction variable";
            return <li key={fact.header}>
              {header && <button type="button" onClick={()=>locate(editorSpan(header.span))}>Loop on line {header.span.start.line}</button>}
              <p>{name} changes by {fact.step}. On condition exit after at least one iteration, {name} is between {fact.ordinary_exit_interval[0]} and {fact.ordinary_exit_interval[1]}.</p>
              {fact.entry_interval && fact.entry_latch_bound != null && <p>At most {fact.entry_latch_bound} updates from the entry range [{fact.entry_interval.join(", ")}].</p>}
              {fact.entry_guard_exit_interval && <p>From those entries, a condition exit leaves {name} in [{fact.entry_guard_exit_interval.join(", ")}].</p>}
            </li>;
          })}</ul>
        </section>}
        {result?.program_analysis?.phase12 ?
        <SemanticStateEvidence analysis={result.program_analysis.phase12} onLocate={locate} /> : <p>No bounded state evidence is available for the selected profile and source.</p>}
        <SymbolTableView symbols={compiler?.symbols ?? null} /></>}
      {needsSemantic && semanticError && <p role="status">{semanticError}</p>}
      {section === "Dataflow" && (active ? <>
        {activeEvidence && semanticEvidence && <ProgramDependencies key={activeEvidence.id} evidence={semanticEvidence} fn={activeEvidence} onLocate={locate}/>}
        <h3>{active.name} · Reaching definitions for returns</h3>
        {active.returns.length ? <ul>{active.returns.map((row,i) => <li key={i}>Return on line {row.span.start.line}
          <ul>{row.definitions.map((definition,j) => <li key={j}><button type="button" aria-pressed={definition.site===activeDefinition} onClick={() => {
            setDefinition(definition.site); locate(definition.span);
          }}>{definition.name} · Block {definition.site} · Line {definition.span.start.line}</button></li>)}</ul>
          {!row.definitions.length && <p>No reaching definition recorded.</p>}</li>)}</ul> : <p>No reachable return evidence recorded.</p>}
        {!!active.effects.length && <p>Analysis limits · {active.effects.join(" · ").replaceAll("_"," ")}</p>}
      </> : <p>{fullC ? "Dataflow analysis is available for Mini-C." : result && !result.compiler_valid
        ? "Compiler errors prevent dataflow analysis." : "Run research analysis to collect return dependencies."}</p>)}
      {section === "Program Relationships" && (active ? <>
        {functions.length > 1 && <label>Relationship function <select value={active.name} onChange={e=>setFn(e.target.value)}>
          {functions.map(row=><option key={row.name}>{row.name}</option>)}</select></label>}
        {activeEvidence && semanticEvidence && <ProgramDependencies key={activeEvidence.id} evidence={semanticEvidence} fn={activeEvidence} onLocate={locate} relationships/>}
        <Relationships functions={functions} selected={active.name} onSelect={setFn}/>
        <p>Recursion · {active.recursion.toLowerCase()}</p>
        {result?.program_analysis?.phase11 && <details><summary>Relational constraints</summary><pre>{JSON.stringify(result.program_analysis.phase11,null,2)}</pre></details>}
      </> : <p>Run analysis with a program-reasoning profile to inspect relationships.</p>)}
      {section === "Candidate Evidence" && <>
        <label><input type="checkbox" checked={experiment} onChange={event=>setExperiment(event.target.checked)}/>
          Include experimental semantic evidence on the next analysis</label>
        {experiment && <ExperimentProfileSelect value={experimentProfile} onChange={setExperimentProfile}/>}
        {result?.presentation && <Suspense fallback={<p role="status">Loading evidence…</p>}>
          <IntentionEvidence key={result.presentation.analysis} report={result} source={code} verification={verification} onLocate={locate}/>
          {result.experiment && <ExperimentEvidence report={result.experiment} onLocate={locate}
            workerSource={visible && workerReady ? code : undefined}/>}
        </Suspense>}
        {result?.candidates.length ? <><p>Candidate Ranking · {result.ranking}</p>{result.candidates.map(candidate => <details key={candidate.id}>
          <summary>{candidate.category.replaceAll("_"," ").toLowerCase()} · {candidate.id}</summary>
          <div className="evidence-actions"><CopyControl text={candidate.proposed_code} label="Copy candidate source"/></div>
          <p>{candidate.hypothesis}</p><p>{candidate.compiler_valid ? "Compiler validation passed" : "Compiler diagnostics remain"}</p>
          <p>{verification?.candidates.find(row=>row.source===candidate.proposed_code)?.behavior.status.replaceAll("_"," ").toLowerCase() ?? "No observed candidate result"}</p>
          {([["Supporting evidence",candidate.evidence],["Contradicting evidence",candidate.counter_evidence ?? []]] as const).map(([title,facts]) =>
            facts.length > 0 && <div className="candidate-facts" key={title}><h4>{title}</h4>
              <ul>{facts.map((fact,i) => <li key={i}>{fact.detail} {fact.span && <button type="button" onClick={()=>locate(fact.span!)}>Line {fact.span.start.line}</button>}</li>)}</ul>
            </div>)}
        </details>)}</> : <p>No candidate evidence on this source and profile.</p>}
        {!!result && <details><summary>Raw engine report</summary><pre>{JSON.stringify(result,null,2)}</pre></details>}
      </>}
      {section === "Verification Results" && <><p>{execution}</p>
        {verification?.original ? <>
          <Evidence label="Original" result={verification.original} onNavigate={span => locate({start:{...span.start,offset:0},end:{...span.start,offset:0}})} />
          {verification.candidates.map(candidate => <Evidence key={candidate.id} label={`Candidate ${candidate.static_rank}`} result={candidate.behavior} />)}
        </> : <p>Run Intention with supplied expectations to collect observations for the current source.</p>}
        <Link to="intention">Open Test Behavior</Link></>}
      {section === "Benchmarks" && <Suspense fallback={<WorkspaceSkeleton layout="benchmarks" label="Loading benchmark datasets…"/>}>
        <ResearchDashboard onLoad={onLoadCase}/></Suspense>}
      {section === "Ablation Studies" && <><p>Phase 12 documented adaptations by enabled component, measured at freeze.</p>
        <table><thead><tr><th scope="col">Component</th><th scope="col">Behavioral</th><th scope="col">Exact</th></tr></thead><tbody>
        {(["state","logical","initialization","coordinate","12"] as const).map(version => {
          const cases = ablations.profiles[version].metrics["adapted-real-defect"];
          return <tr key={version}><th scope="row">{version === "12" ? "Combined" : version}</th><td><ResultBar metric={cases.behavioral}/></td><td><ResultBar metric={cases.exact}/></td></tr>;
        })}</tbody></table></>}
      </div>
    </div>
    <div className="research-right"><Splitter label="Resize research evidence panel" layout={evidenceLayout} align="start"/><Benchmarks />
      <section className="paper-card"><h2><TreeStructure /> Technical Data</h2>
        {graph && active ? <dl className="flow-facts"><dt>Function</dt><dd>{active.name}</dd><dt>Basic blocks</dt><dd>{graph.blocks.length}</dd>
          <dt>Edges</dt><dd>{graph.edges.length}</dd><dt>Loop conditions</dt><dd>{graph.blocks.filter(row => row.kind === "loop_header").length}</dd>
          <dt>Return type</dt><dd>{active.return_type}</dd></dl> : <p>Analyze a Mini-C function to see live graph metrics.</p>}
      </section>
      <section className="paper-card"><h2>Historical workbench</h2><p>Reproduce older engine outputs, recorded demonstrations and advanced verification settings.</p>
        <a href="/classic" target="_blank" rel="opener" onClick={() => {
          try { sessionStorage.setItem("intentforge-classic-source",JSON.stringify({code,fullC})); } catch { /* Storage can be disabled. */ }
        }}>Open historical workbench ↗</a></section>
    </div>
  </>;
}
