import { Link } from "./routes";
import { ArrowUpRight, CheckCircle, Code, GitBranch, ListBullets, Sparkle, Stack, WarningCircle } from "@phosphor-icons/react";
import type { AnalysisResponse, Diagnostic, IntentionResponse, Scope, SourceSpan, Token } from "../types/compiler";
import { TokenTable, tokenClass } from "../components/TokenTable";
import type { Tab } from "../components/InspectorTabs";
import { FlowDiagram } from "./Graph";

export function getFunctions(analysis: AnalysisResponse | null) {
  const nodes = analysis?.ast?.functions;
  if (!Array.isArray(nodes)) return [];
  return (nodes as { name: string; return_type: string; parameters: { name: string; type_name: string }[] }[])
    .map((item) => ({ name: item.name, result: item.return_type,
      parameters: item.parameters.map(({name, type_name}) => ({name, type: type_name})) }));
}

function variableCount(scope: Scope): number {
  return scope.symbols.filter((symbol) => ["variable", "array", "parameter"].includes(symbol.kind.toLowerCase())).length
    + scope.children.reduce((total, child) => total + variableCount(child), 0);
}

export function CompileResult({ analysis, diagnostics, busy, focus, onFix, onInspect, correction, technical }: {
  analysis: AnalysisResponse | null;
  diagnostics: Diagnostic[];
  busy: string | null;
  focus: (d: Diagnostic) => void;
  onFix: () => void;
  onInspect: (tab: Tab) => void;
  correction: boolean;
  technical: React.ReactNode;
}) {
  const phases = [["lexical", "Lexical analysis", Code], ["syntax", "Syntax analysis", Stack],
    ["semantic", "Semantic analysis", GitBranch]] as const;
  return <aside className="paper-card compile-status" data-pending={!!busy} aria-label="Compilation result">
    <header><span className="heading-icon"><Code size={24} /></span>
      <div><h2>{busy ? "Checking source…" : !analysis ? "Compilation Result" : analysis.success ? "Compilation Successful"
        : `${diagnostics.length} compilation ${diagnostics.length === 1 ? "issue" : "issues"}`}</h2>
      <p>{analysis?.success ? "The source passed all compiler checks."
        : analysis ? "Open a diagnostic to inspect its source location." : "Analyze your source to see results here."}</p></div>
    </header>
    <div className="pipeline-summary" key={analysis ? "completed" : busy ? "loading" : "idle"}>{phases.map(([phase,title,Icon]) => {
      const result = analysis?.[phase];
      const success = result?.success;
      const count = result?.errors.length ?? 0;
      return <div key={phase}>{success ? <CheckCircle size={18} className="pipeline-pass" /> : <Icon size={18} />}<span>{title}</span>
        <div className="pipeline-detail">
          {phase === "lexical" && analysis?.token_count !== undefined && <small>{analysis.token_count} tokens</small>}
          {phase !== "lexical" && success !== null && analysis && <small>{count} diagnostics</small>}
          <span className={`p14-badge ${success ? "success" : success === false ? "error" : ""}`}>
            {success ? "Passed" : success === false ? "Issues" : analysis ? "Not run" : "Pending"}</span>
        </div>
      </div>;
    })}</div>
    {analysis?.success ? <div className="compile-next"><button type="button" onClick={()=>onInspect("Tokens")}>Inspect tokens <ArrowUpRight size={14}/></button>
      <button type="button" onClick={()=>onInspect("AST")}>Inspect AST <ArrowUpRight size={14}/></button></div>
      : !analysis && !busy && <Link to="examples">Browse source examples</Link>}
    {!!diagnostics.length && <><ul className="compile-issues">{diagnostics.map((d,index) => <li key={d.diagnostic_id ?? index}>
      <button type="button" onClick={() => focus(d)}><WarningCircle size={16} /><span>{d.message}</span><small>Line {d.line}</small></button>
    </li>)}</ul>
    {analysis && !analysis.syntax.success && <button type="button" disabled={!!busy} onClick={onFix}>Find compiler fixes</button>}</>}
    {correction && <details><summary>Repair Summary</summary>{technical}</details>}
  </aside>;
}

export function Overview({ analysis, program, code, locate }: {
  analysis: AnalysisResponse | null; program: IntentionResponse["program_analysis"] | null; code: string;
  locate: (span: SourceSpan) => void;
}) {
  const functions = getFunctions(analysis);
  const main = functions.find(f => f.name === "main") ?? functions[0];
  const graph = (program?.functions.find(fn => fn.name === main?.name) ?? program?.functions[0])?.cfg;
  return <div className="program-overview">
    <div><h2>Program Overview</h2>
      <p>{!analysis ? "Run Analyze Code to populate the overview." : !analysis.success ? "The compiler could only analyze part of this source."
        : main ? `${main.name} returns ${main.result}${main.parameters.length ? ` and takes ${main.parameters.length} input${main.parameters.length === 1 ? "" : "s"}` : " and takes no inputs"}.`
        : "The compiler found no function definitions."}</p>
      {analysis && <dl className="overview-metrics">
        <div><dt>Functions</dt><dd>{analysis.ast ? functions.length : "—"}</dd></div>
        <div><dt>Variables</dt><dd>{analysis.symbols ? variableCount(analysis.symbols.root) : "—"}</dd></div>
        <div><dt>Return type{main ? ` (${main.name})` : ""}</dt><dd>{main?.result ?? "—"}</dd></div>
      </dl>}
      {graph && <Link to="research">Explore Analysis <span aria-hidden="true">→</span></Link>}
    </div>
    {graph && <FlowDiagram key={code} graph={graph} code={code} onLocate={locate} compact />}
  </div>;
}

export function TokenInspector({ tokens, analysis, locate }: { tokens: Token[] | null; analysis: AnalysisResponse | null; locate:(span:SourceSpan)=>void }) {
  const totals = new Map<string,number>();
  for (const token of tokens ?? []) {
    const kind = tokenClass(token.type);
    totals.set(kind, (totals.get(kind) ?? 0) + 1);
  }
  const functions = getFunctions(analysis);
  return <div className="token-inspector">
    <section aria-label="Token Stream">
      <div className="card-heading"><h2><ListBullets size={19}/> Token Stream</h2>{tokens && <span className="p14-badge">{tokens.length} tokens</span>}</div>
      <div className="table-scroll"><TokenTable tokens={tokens} product onLocate={locate}/></div>
    </section>
    <aside aria-label="Token Insight">
      <h2><Sparkle size={19}/> Token Insight</h2>
      {totals.size ? <dl>{Array.from(totals, ([kind,count])=><div key={kind}><dt>{kind}</dt><dd>{count}</dd></div>)}</dl>
        : <p>No token classes to summarize.</p>}
      {functions.length > 0 && <><h3>Functions in the parsed source</h3><ul>{functions.map(fn=>
        <li key={fn.name}><code>{fn.result} {fn.name}({fn.parameters.map(param=>`${param.type} ${param.name}`).join(", ")})</code></li>)}</ul></>}
    </aside>
  </div>;
}
