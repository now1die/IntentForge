import { ClassicAppearance } from "./product/ClassicAppearance";
import { WorkspaceSkeleton } from "./product/WorkspaceSkeleton";
import { CopyControl, FocusRegion, Splitter, useWorkspaceSize } from "./product/WorkspaceControls";
import { ProductShell } from "./product/Shell";
import { goTo, Link, readDestination, type Destination } from "./product/routes";
import { useReducedMotion } from "./product/motion";
import { CompileResult, Overview, TokenInspector, getFunctions } from "./product/compiler";
import { IntentionWorkspace, INTENTFORGE_ENGINE, type ExampleCase, type Expected } from "./product/Intention";
import type { Lesson } from "./product/Examples";
import type { ExecutionCapability, VerificationResponse } from "./components/InteractiveBehavior";
import type { IntentionResponse, SourceSpan } from "./types/compiler";
import "./product/product.css";
import "./product/theme.css";
import { Phase12Demo } from "./components/Phase12Demo";
import { InteractiveBehavior } from "./components/InteractiveBehavior";
import { BehaviorDemo } from "./components/BehaviorDemo";
import { ClangEvidence } from "./components/ClangEvidence";
import type { ClangAnalysis, ClangCapability, ClangSpan } from "./types/clang";
import { SharedEvidence } from "./components/SharedEvidence";
import { IntentionPanel } from "./components/IntentionPanel";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { FileCode, X, ArrowRight, ArrowCounterClockwise, Play } from "@phosphor-icons/react";
import { Toolbar } from "./components/Toolbar";
import { CodeEditor } from "./components/LazyCodeEditor";
import type { EditorEvidence, InlinePreview } from "./components/editorEvidence";
import type { RuntimeSpan } from "./product/ExecutionPlayback";
import type { HistoryEvent, HistoryRecorder } from "./product/RepairTimeline";
import { authoredIntention, draftConsent, readWorkspaceDraft, setDraftConsent, writeWorkspaceDraft,
  type AuthoredIntention, type WorkspaceDraft } from "./product/workspaceDraft";
import type { EditorChanges, EditorHandle } from "./components/CodeEditor";
import { AnalysisPanel } from "./components/AnalysisPanel";
import { DiagnosticList } from "./components/DiagnosticList";
import { InspectorTabs, tabs, type Tab } from "./components/InspectorTabs";
import { ASTView } from "./components/ASTView";
import { SymbolTableView } from "./components/SymbolTableView";
import { TokenTable } from "./components/TokenTable";
import {
  CorrectionPanel,
} from "./components/CorrectionPanel";
import { DEFAULT_CODE } from "./constants/examples";
import {
  analyzeCode,
  analyzeIntention,
  getExecutionCapability,
  analyzeC,
  clangCapability,
  checkHealth,
  correctCode,
  getCorrectionOptions,
  getTokens,
  inspectProgram,
  validateCorrection,
} from "./services/api";
import type {
  AnalysisResponse,
  CorrectionOptionsResponse,
  CorrectionResponse,
  Diagnostic,
  Health,
  Token,
} from "./types/compiler";

const RepairTimeline = lazy(()=>import("./product/RepairTimeline").then(module=>({default:module.RepairTimeline})));
const ResearchWorkspace = lazy(() => import("./product/Research").then(module=>({default:module.ResearchWorkspace})));
const Landing = lazy(() => import("./product/Landing"));
const ExamplesWorkspace = lazy(() => import("./product/Examples").then(module => ({default:module.ExamplesWorkspace})));

function initialClassicSource() {
  try {
    const value = sessionStorage.getItem("intentforge-classic-source");
    sessionStorage.removeItem("intentforge-classic-source");
    if (value) {
      const saved = JSON.parse(value);
      if (typeof saved.code === "string") return saved as { code: string; fullC: boolean };
    }
  } catch { /* The workbench also runs without session storage. */ }
  return { code: DEFAULT_CODE, fullC: false };
}

const classicSource = window.location.pathname.replace(/\/$/, "") === "/classic" ? initialClassicSource() : {code:DEFAULT_CODE,fullC:false};

export default function App() {
  const classic = window.location.pathname.replace(/\/$/, "") === "/classic";
  // Reading the one-time transfer must survive StrictMode's duplicate initializer.
  const initial = classic ? classicSource : {code:DEFAULT_CODE,fullC:false};
  const [appliedLines, setAppliedLines] = useState<number[]>([]);
  const [sourceLine, setSourceLine] = useState<number>();
  const [page, setPage] = useState<Destination>(readDestination);
  const [visitedResearch,setVisitedResearch] = useState(page==="research");
  useEffect(()=>{if (page==="research") setVisitedResearch(true);},[page]);
  const compilerLayout = useWorkspaceSize("compiler");
  const intentionLayout = useWorkspaceSize("intention");
  const researchLayout = useWorkspaceSize("research-source");
  const evidenceLayout = useWorkspaceSize("research-evidence");
  const reduced = useReducedMotion();
  const viewState = useRef<{source:string; value:ReturnType<EditorHandle["saveViewState"]>} | null>(null);
  const [execution, setExecution] = useState<ExecutionCapability | null>(null);
  const [expected, setExpected] = useState<Expected>({ key:0,entry:"",examples:[] });
  const [researchTests, setResearchTests] = useState<{ rows:ExampleCase[]; entry:string }>({rows:[],entry:""});
  const [traceSpan, setTraceSpan] = useState<RuntimeSpan>();
  const [program, setProgram] = useState<IntentionResponse | null>(null);
  const [guided, setGuided] = useState<IntentionResponse | null>(null);
  const [verification, setVerification] = useState<VerificationResponse | null>(null);
  const [dirty, setDirty] = useState(false);
  const [history,setHistory]=useState<HistoryEvent[]>([]);
  const [historyOpen,setHistoryOpen]=useState(false);
  const historySequence=useRef(0);
  const [intentionDraft,setIntentionDraft] = useState<AuthoredIntention>();
  const [restored,setRestored] = useState<{key:number;value:AuthoredIntention}|null>(null);
  const [draftEnabled,setDraftEnabled] = useState(draftConsent);
  const [recoverable,setRecoverable] = useState(readWorkspaceDraft);
  const [editorEvidence,setEditorEvidence] = useState<EditorEvidence>();
  const [bookmarks,setBookmarks] = useState<number[]>([]);
  const bookmarkLines=useRef<number[]>([]);
  const [minimap,setMinimap] = useState(false);
  const [preview,setPreview] = useState<InlinePreview>();
  const [showPreview,setShowPreview] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);
  const importSequence = useRef(0);
  const [workspaceAlert,setWorkspaceAlert] = useState("");
  const [pendingExample, setPendingExample] = useState<Lesson | null>(null);
  const capabilityTask = useRef<AbortController | null>(null);
  const pendingCapability = useRef<Promise<ExecutionCapability | null> | null>(null);
  useEffect(() => {
    const navigate = () => {
      const next = readDestination();
      const instance = editor.current;
      if (instance && !instance.getModel()?.isDisposed()) {
        viewState.current = {source:current.current, value:instance.saveViewState()};
      }
      setPage(next);
    };
    window.addEventListener("popstate", navigate);
    return () => window.removeEventListener("popstate", navigate);
  }, []);
  async function waitForExecution() {
    let pending = pendingCapability.current;
    while (pending) {
      const result = await pending;
      if (pending === pendingCapability.current) return result;
      pending = pendingCapability.current;
    }
    return null;
  }
  function refreshConnections() {
    void refreshHealth();
    if (classic) return;
    capabilityTask.current?.abort();
    if (window.location.port === "4173") {
      const disabled = {status:"disabled",detail:"Production preview supports analysis. Use the local development workbench for runtime tests."};
      pendingCapability.current = Promise.resolve(disabled);
      setExecution(disabled);
      return;
    }
    const controller = new AbortController();
    capabilityTask.current = controller;
    setExecution(null);
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]);
    pendingCapability.current = getExecutionCapability(signal)
      .catch(() => ({status:"worker_unavailable",detail:"The execution gateway is unavailable."}))
      .then(value => {
        if (controller.signal.aborted) return null;
        setExecution(value);
        return value;
      });
  }
  const [language, setLanguage] = useState<"mini" | "clang">(initial.fullC ? "clang" : "mini");
  const [standard, setStandard] = useState("c17");
  const [clang, setClang] = useState<ClangCapability | null>(null);
  const [cResult, setCResult] = useState<ClangAnalysis | null>(null);
  const fullC = language === "clang";
  const [code, setCode] = useState(initial.code);
  const [health, setHealth] = useState<Health | null>(null);
  const [checking, setChecking] = useState(true);
  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(null);
  const [correction, setCorrection] = useState<CorrectionResponse | null>(null);
  const [correctionOptions, setCorrectionOptions] = useState<CorrectionOptionsResponse | null>(null);
  const [tokens, setTokens] = useState<Token[] | null>(null);
  const [active, setActive] = useState<Tab>(classic ? "Diagnostics" : "Overview");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("Ready to analyze");
  const [selected, setSelected] = useState<Diagnostic | null>(null);
  const editor = useRef<EditorHandle | null>(null);
  const pendingLocation = useRef<{span:SourceSpan; source:string; page:typeof page} | null>(null);
  const current = useRef(initial.code);
  const task = useRef<AbortController | null>(null);
  const tokenTask = useRef<AbortController | null>(null);
  const healthTask = useRef<AbortController | null>(null);
  const [tokenLoading, setTokenLoading] = useState(false);
  const diagnostics = analysis
    ? [
        ...analysis.lexical.errors,
        ...analysis.syntax.errors,
        ...analysis.semantic.errors,
      ]
    : [];
  async function refreshHealth() {
    healthTask.current?.abort();
    const controller = new AbortController();
    healthTask.current = controller;
    setChecking(true);
    try {
      const result = await checkHealth(controller.signal);
      if (!controller.signal.aborted) setHealth(result);
    } catch {
      if (!controller.signal.aborted) setHealth(null);
    } finally {
      if (!controller.signal.aborted) setChecking(false);
    }
  }
  useEffect(() => {
    refreshConnections();
    return () => {
      task.current?.abort();
      tokenTask.current?.abort();
      healthTask.current?.abort();
      capabilityTask.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!fullC) return;
    const controller = new AbortController();
    setClang(null);
    clangCapability(controller.signal).then((result) => {
      if (!controller.signal.aborted) setClang(result);
    }).catch(() => {
      if (!controller.signal.aborted) setClang({ status: "unavailable", version: null, standards: [],
        features: [], unsupported: [], detail: "Clang capability discovery could not reach the backend." });
    });
    return () => controller.abort();
  }, [fullC]);

  useEffect(()=>{
    if (classic || fullC || !analysis?.success || !(page==="compiler" || page==="intention" || page==="research")) return;
    const controller = new AbortController();
    void inspectProgram(code,controller.signal).then(program=>{
      if (!controller.signal.aborted) setEditorEvidence({code,program});
    }).catch(()=>{ /* The editor keeps core editing available when the optional evidence endpoint fails. */ });
    return ()=>controller.abort();
  },[analysis,code,fullC,page,classic]);
  useEffect(()=>{
    if (!draftEnabled || recoverable || classic || (!dirty && !intentionDraft?.rows.length && !Object.keys(intentionDraft?.fields ?? {}).length)) return;
    const timeout=window.setTimeout(()=>{
      const saved=writeWorkspaceDraft({schema:1,code,language,intention:intentionDraft});
      if (!saved) setWorkspaceAlert("Local recovery could not save this draft. The browser storage or draft size limit may have been reached.");
    },350);
    return ()=>window.clearTimeout(timeout);
  },[draftEnabled,recoverable,classic,dirty,code,language,intentionDraft]);

  function changeSource(value: string, event?: EditorChanges) {
    if (value !== current.current) pendingLocation.current = null;
    const previousBookmarks=bookmarkLines.current;
    if (previousBookmarks.length) {
      const mapped=event && !event.isFlush ? previousBookmarks.flatMap(line=>{
        let shift=0;
        for (const {range,text} of event.changes) {
          if (range.startLineNumber>line) continue;
          const added=text.split("\n").length-1;
          const removed=range.endLineNumber-range.startLineNumber;
          if (range.endLineNumber<line) {
            shift+=added-removed;
          } else if (range.startLineNumber===line && !removed) {
            if (range.startColumn===1 && range.endColumn===1) shift+=added;
          } else if (range.endLineNumber===line && range.endColumn===1 && (range.startColumn===1 || added)) {
            shift+=added-removed;
          } else {
            return [];
          }
        }
        return [line+shift];
      }) : [];
      if (mapped.length<previousBookmarks.length) setWorkspaceAlert("Bookmarks cleared where source locations could not be preserved.");
      bookmarkLines.current=[...new Set(mapped)];
      setBookmarks(bookmarkLines.current);
    }
    setEditorEvidence(undefined);setPreview(undefined);setShowPreview(false);setTraceSpan(undefined);
    setAppliedLines([]);
    if (current.current !== value) setDirty(true);
    setProgram(null);
    setGuided(null);
    setVerification(null);
    task.current?.abort();
    tokenTask.current?.abort();
    setBusy(null);
    setTokenLoading(false);
    current.current = value;
    setCode(value);
    setAnalysis(null);
    setCResult(null);
    setCorrection(null);
    setCorrectionOptions(null);
    setTokens(null);
    setSelected(null);
    setError(null);
    setNotice("Source changed. Analyze to refresh results.");
  }
  async function loadTokens() {
    tokenTask.current?.abort();
    const controller = new AbortController();
    tokenTask.current = controller;
    setTokenLoading(true);
    try {
      const result = await getTokens(current.current, controller.signal);
      if (!controller.signal.aborted) setTokens(result.tokens);
    } catch (err) {
      if (!controller.signal.aborted)
        setError(err instanceof Error ? err.message : "Token request failed.");
    } finally {
      if (!controller.signal.aborted) setTokenLoading(false);
    }
  }
  function selectTab(tab: Tab) {
    setActive(tab);
    if (tab === "Tokens" && !tokens) void loadTokens();
  }
  const recordHistory:HistoryRecorder = (event,source,detail,authored=intentionDraft,candidates,identity,snapshot) => {
    if (classic || source.length>24_000 || current.current!==source) return;
    const id=++historySequence.current;
    const item:HistoryEvent={schemaVersion:1,id,event,at:Date.now(),detail,
      identity:event==="Original snapshot" ? {sourceSnapshot:id} : identity,
      snapshot:snapshot ?? {schema:1,code:source,language,intention:authored ? authoredIntention(authored) : undefined},
      candidates:candidates?.slice(0,8).filter(row=>row.proposed_code.length<=24_000).map((row,index)=>({
        id:row.id,proposed_code:row.proposed_code,edits:row.edits.slice(0,12),compiler_valid:row.compiler_valid,
        label:`${event==="Repair approved" ? "Approved repair" : `Candidate ${index+1}`} · ${row.category.replaceAll("_"," ").toLowerCase()}`,
      }))};
    setHistory(rows=>[...rows.slice(-19),item]);
    return id;
  };

  async function run(mode: "analyze" | "correct", source = current.current, forceMini = false) {
    task.current?.abort();
    const controller = new AbortController();
    task.current = controller;
    setBusy(mode);
    setError(null);
    setAnalysis(null);
    setSelected(null);
    setCorrection(null);
    setCResult(null);
    try {
      if (fullC && !forceMini) {
        if (mode !== "analyze") return;
        const result = await analyzeC(source, standard, controller.signal);
        if (controller.signal.aborted) return;
        setCResult(result);
        recordHistory("Compiler analysis",source,result.status);
        setNotice(result.status === "ok" ? "Clang analysis complete." : result.detail ?? "Clang reported diagnostics.");
      } else if (mode === "analyze") {
        const result = await analyzeCode(source, controller.signal);
        if (controller.signal.aborted) return;
        setAnalysis(result);
        recordHistory("Compiler analysis",source,result.success?"Passed Mini-C compiler checks":"Mini-C diagnostics recorded");
        setSelected(
          [
            ...result.lexical.errors,
            ...result.syntax.errors,
            ...result.semantic.errors,
          ][0] ?? null,
        );
        setNotice(
          result.success
            ? "Analysis complete. All checks passed."
            : "Analysis complete. Diagnostics available.",
        );
        setActive(classic || !result.success ? "Diagnostics" : "Overview");
        if (!classic && result.success) {
          try {
            const overview = await analyzeIntention(source,null,"code_only",controller.signal,INTENTFORGE_ENGINE,undefined,true);
            if (!controller.signal.aborted) setProgram(overview);
          } catch { /* A completed compiler result remains usable when graph evidence is unavailable. */ }
        }
      } else {
        // Analyze the original buffer for correctly positioned markers. Correction diagnostics
        // refer to a different source version and are shown only in the review editor.
        const [result, original, optionResult] = await Promise.all([
          correctCode(source, controller.signal),
          analyzeCode(source, controller.signal),
          getCorrectionOptions(source, controller.signal),
        ]);
        if (controller.signal.aborted) return;
        setCorrection(result);
        setCorrectionOptions(optionResult);
        setAnalysis(original);
        setSelected(result.history[0]?.original_error ?? null);
        setActive("Corrections");
        setNotice(
          result.corrected_code !== source || optionResult.options.length > 0 ||
          result.history.some((entry) => entry.status === "SUGGESTED" && entry.validation?.valid)
            ? "Correction ready for review. Source has not changed."
            : result.success
              ? "Source passes syntax checks. See analysis for semantic diagnostics."
              : "No correction applied. Review the unresolved result.",
        );
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : "Request failed.");
        setNotice("Request did not complete.");
      }
    } finally {
      if (!controller.signal.aborted) setBusy(null);
    }
  }
  function locate(span: SourceSpan) {
    const instance = editor.current;
    if (!instance) {
      pendingLocation.current = {span, source:current.current, page};
      return;
    }
    instance.revealLineInCenter(span.start.line, reduced ? 1 : 0);
    instance.setSelection({startLineNumber:span.start.line, startColumn:span.start.column,
      endLineNumber:span.end.line,endColumn:span.end.column});
    instance.focus();
    setSourceLine(span.start.line);
  }
  function focusClang(span: ClangSpan) {
    editor.current?.revealLineInCenter(span.start.line);
    editor.current?.setPosition({ lineNumber: span.start.line, column: span.start.column });
    editor.current?.focus();
  }

  function focusDiagnostic(d: Diagnostic) {
    setSelected(d);
    editor.current?.revealLineInCenter(d.line, reduced ? 1 : 0);
    editor.current?.setPosition({ lineNumber: d.line, column: d.column });
    editor.current?.focus();
  }
  function applyCode(value: string, label: string) {
    if (!value || current.current !== (correction?.original_code ?? current.current)) return;
    changeSource(value);
    setNotice(`${label} applied. Validating source…`);
    void run("analyze", value);
  }

  function applyIntention(original: string, proposed: string, changedLines: number[] = []) {
    if (current.current !== original) return;
    changeSource(proposed);
    setAppliedLines(changedLines);
    setNotice("Reviewed intention repair applied. Validating source…");
    void run("analyze", proposed);
  }

  async function validateCustomCode(value: string) {
    const response = await validateCorrection(current.current, value);
    return { valid: response.valid, message: response.message };
  }

  function loadExample(example: NonNullable<typeof pendingExample>) {
    changeSource(example.source);
    setDirty(false);
    setLanguage("mini");
    const rows = example.tests ?? [];
    const entry = example.entry ?? "";
    setExpected(previous => ({key: previous.key + 1,entry,examples:rows}));
    setResearchTests({rows,entry});
    setPendingExample(null);
    goTo(example.route);
    if (health) void run("analyze", example.source, true);
  }

  function toggleDraft(enabled:boolean) {
    if (!setDraftConsent(enabled)){setWorkspaceAlert("Browser storage is unavailable.");return;}
    setDraftEnabled(enabled);
    if (!enabled) setRecoverable(null);
  }

  function restoreDraft(snapshot:WorkspaceDraft, fromHistory=false) {
    if (dirty && !window.confirm("Replace the current edited source and require fresh analysis?")) return;
    changeSource(snapshot.code);
    setLanguage(snapshot.language);
    setExpected(old=>({key:old.key+1,entry:"",examples:[]}));
    setResearchTests({entry:"",rows:[]});
    setRestored(snapshot.intention ? {key:Date.now(),value:snapshot.intention} : null);
    setRecoverable(null);
    if (fromHistory) recordHistory("Snapshot restored",snapshot.code,"Source restored as a fresh draft.",undefined,undefined,undefined,snapshot);
    setWorkspaceAlert(fromHistory ? "Snapshot restored. Analyze to collect fresh evidence." : "Draft restored. Analyze to collect fresh evidence.");
  }

  async function importSource(file?:File) {
    if (!file) return;
    const revision=++importSequence.current;
    const sourceBeforeRead=current.current;
    if (!/\.(?:c|mc|txt)$/i.test(file.name)) {setWorkspaceAlert("Select a .c, .mc or .txt source file.");return;}
    if (file.size>48_000) {setWorkspaceAlert("Source files must be at most 48 KB.");return;}
    try {
      const bytes=await file.arrayBuffer();
      if (revision!==importSequence.current) return;
      const source=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
      if (source.includes("\0") || source.length>24_000) throw new Error("Source must be a UTF-8 text file up to 24,000 characters.");
      if ((dirty || current.current!==sourceBeforeRead) && !window.confirm("Replace the current edited source with this file?")) return;
      changeSource(source);
      setWorkspaceAlert("Source imported. Analyze the new source when ready.");
    } catch(failure) {
      if (revision===importSequence.current)
        setWorkspaceAlert(failure instanceof TypeError ? "The selected file is not valid UTF-8 source." : failure instanceof Error ? failure.message : "Source import failed.");
    }
  }

  async function exportSource() {
    try {
      const {saveFile}=await import("./product/graphExport");
      saveFile(new Blob([current.current],{type:"text/plain;charset=utf-8"}),fullC?"main.c":"main.mc");
    } catch {setWorkspaceAlert("Source export failed.");}
  }

  function bookmark() {
    const line=editor.current?.getPosition()?.lineNumber;
    if (!line) return;
    const rows=bookmarkLines.current;
    bookmarkLines.current=rows.includes(line) ? rows.filter(row=>row!==line) : [...rows,line].slice(-20).sort((a,b)=>a-b);
    setBookmarks(bookmarkLines.current);
  }

  function jumpBookmark(line:number) {
    editor.current?.revealLineInCenter(line);
    editor.current?.setPosition({lineNumber:line,column:1});
    editor.current?.focus();
  }

  const languageControl = <label>Language <select value={language} onChange={(event) => {
    changeSource(current.current); setLanguage(event.target.value === "clang" ? "clang" : "mini"); setActive("Overview");
  }}><option value="mini">Mini-C</option><option value="clang">C / Clang</option></select></label>;
  const sourceActions = <>
    <button className="primary analyze-source" type="button" disabled={!!busy || (fullC && clang?.status !== "available")}
      onClick={() => void run("analyze")}><Play size={14} weight="fill" aria-hidden="true"/>{busy === "analyze" ? "Analyzing…" : "Analyze Code"}</button>
    <button type="button" disabled={!!busy} onClick={() => {
      changeSource(fullC ? "int main(void) { return 0; }\n" : DEFAULT_CODE);
      setDirty(false); setNotice("Default source restored.");
    }}><ArrowCounterClockwise size={14} aria-hidden="true"/> Reset</button>
  </>;

  const sourceWorkspace = (workspaceActions?: React.ReactNode) => (
        <section className="editor-panel" aria-label="Source workspace">
          <div className="editor-heading">
            <span className="file-tab">
              <FileCode size={17} />
              {fullC ? "main.c" : "main.mc"}
            </span>
            <span>
              {fullC ? "C / Clang" : "Mini-C"} <ArrowRight size={12} /> backend analysis
            </span>
            {workspaceActions && <div className="editor-actions">{workspaceActions}</div>}
          </div>
          <div
            className="source-editor"
            onKeyDown={(event) => event.stopPropagation()}
          >
            <CodeEditor
              code={code}
              editorial={!classic}
              appliedLines={appliedLines}
              traceSpan={page === "research" ? traceSpan : undefined}
              evidence={editorEvidence?.code===code ? editorEvidence : undefined} bookmarks={bookmarks} minimap={minimap}
              preview={showPreview && page==="intention" ? preview : undefined}
              onChange={changeSource}
              diagnostics={diagnostics}
              fullC={fullC}
              clangDiagnostics={cResult?.units[0]?.diagnostics}
              onReady={(instance) => {
                editor.current = instance;
                if (viewState.current?.source === current.current && viewState.current.value) instance.restoreViewState(viewState.current.value);
                if (!classic) instance.onDidChangeCursorPosition(event=>setSourceLine(event.position.lineNumber));
                instance.onDidDispose(() => { if (editor.current === instance) editor.current = null; });
                const request = pendingLocation.current;
                pendingLocation.current = null;
                if (request?.source === current.current && request.page === page) locate(request.span);
              }}
            />
          </div>
          {!classic && <details className="editor-intelligence">
            <summary>Editor tools</summary>
            <div className="action-row">
              <button type="button" aria-pressed={minimap} onClick={()=>setMinimap(!minimap)}>Minimap</button>
              <button type="button" onClick={bookmark}>Toggle line bookmark</button>
              {preview?.source===code && preview.edits.length>0 && page==="intention" ? <button type="button" aria-pressed={showPreview}
                onClick={()=>setShowPreview(!showPreview)}>Inline repair preview</button> : null}
              <button type="button" onClick={()=>importInput.current?.click()}>Import source</button>
              <button type="button" onClick={()=>void exportSource()}>Export source</button>
              <input ref={importInput} type="file" accept=".c,.mc,.txt,text/plain" hidden onChange={event=>{
                const file=event.target.files?.[0];event.target.value="";void importSource(file);
              }}/>
              {bookmarks.map(line=><button key={line} type="button" onClick={()=>jumpBookmark(line)}>Bookmark {line}</button>)}
            </div>
            {showPreview && preview?.source===code && page==="intention" && <section aria-label="Inline repair evidence">
              <p>Candidate <code>{preview.id}</code> · {preview.edits.length} proposed {preview.edits.length===1 ? "edit" : "edits"}</p>
              {preview.evidence[0] && <p>{preview.evidence[0].detail}</p>}
              <button type="button" onClick={()=>{
                const diff=document.getElementById("active-repair-diff");
                diff?.focus({preventScroll:true});
                diff?.scrollIntoView({block:"start"});
              }}>Open full repair diff</button>
            </section>}
            {editorEvidence && <p>F12 opens the lexical definition. Shift+F12 lists references for a scoped symbol.</p>}
          </details>}
          <div className="editor-footer">
            <span>{code.split("\n").length} lines</span>
            <span>UTF-8</span>
            <span>Spaces: 4</span>
            {classic ? <span className="editor-mode">Editing only</span> :
              page !== "compiler" && <div className="source-tools">{sourceActions}</div>}
          </div>
        </section>
  );
  const clangControls = (
<section className="editor-panel clang-overview" aria-label="Clang capability">
          <h2>C / Clang</h2>
          <p>{clang?.detail ?? "Checking Clang availability…"}</p>
          {clang?.version && <p>Clang {clang.version} · Syntax and type analysis</p>}
          <label className="language-picker">C standard <select value={standard} onChange={(event) => {
            changeSource(current.current);
            setStandard(event.target.value);
          }}>
            {["c99", "c11", "c17", "c23"].map((name) => <option key={name}>{name}</option>)}
          </select></label>
          <p>Includes resolve only to files supplied to the API. This editor analyzes one file.</p>
          <p>Intelligent repair, linking and execution are unavailable in C mode.</p>
        </section>  );

  if (!classic) {
    const functions = getFunctions(analysis);
    const connection = checking ? "Connecting…" : health ? "Backend connected" : "Backend offline";
    const worker = !health ? "Restricted worker status unavailable" : !execution ? "Checking restricted worker…" : execution.status === "available"
      ? "Restricted worker ready" : "Analysis only · restricted worker unavailable";
    const hasEditor = page === "compiler" || page === "intention" || page === "research";
    const layout = page === "compiler" ? compilerLayout : page === "intention" ? intentionLayout : researchLayout;
    const graphFocus = () => document.querySelector<HTMLButtonElement>('button[aria-label="Focus control-flow graph"]')?.click();
    const runMonacoCommand = (id:string) => {
      const instance=editor.current;
      instance?.focus();
      instance?.trigger("intentforge.command-palette",id,undefined);
    };
    const commands = [
      { label:"Focus source editor", available:hasEditor, run:()=>document.querySelector<HTMLButtonElement>('button[aria-label="Focus source editor"]')?.click() },
      { label:"Analyze current source", available:hasEditor && !busy && (!fullC || clang?.status === "available"), run:()=>void run("analyze") },
      { label:"Toggle line bookmark", available:hasEditor,run:bookmark },
      ...bookmarks.map(line=>({label:`Go to bookmark on line ${line}`,available:hasEditor,run:()=>jumpBookmark(line)})),
      { label:"Import source", available:hasEditor,run:()=>importInput.current?.click() },
      { label:"Export source", available:hasEditor,run:()=>void exportSource() },
      { label:"Toggle editor minimap", available:hasEditor,run:()=>setMinimap(value=>!value) },
      { label:"Go to lexical definition", available:hasEditor && !!editorEvidence,run:()=>runMonacoCommand("editor.action.revealDefinition") },
      { label:"Find scoped references", available:hasEditor && !!editorEvidence,run:()=>runMonacoCommand("editor.action.referenceSearch.trigger") },
      { label:"Open intention evidence graph", available:page==="intention" && !!guided?.presentation,run:()=>{
        const panel=document.querySelector<HTMLDetailsElement>(".intention-evidence-panel");
        if(panel){panel.open=true;panel.scrollIntoView({block:"nearest"});}
      } },
      { label:"Open repair history", available:page==="intention" || page==="research",run:()=>{
        setHistoryOpen(true);document.querySelector(".history-card")?.scrollIntoView({block:"nearest"});
      } },
      { label:"Open execution visualization", available:page==="research",run:()=>{
        [...document.querySelectorAll<HTMLButtonElement>(".research-sections button")].find(row=>row.textContent==="Control-flow graph")?.click();
        requestAnimationFrame(()=>document.querySelector(".execution-player")?.scrollIntoView({block:"nearest"}));
      } },
      { label:"Change theme", available:page!=="home" && page!=="missing",run:()=>openPanel('button[aria-label="Settings"]') },
      { label:"Focus control-flow graph", available:()=>page === "research" && !!document.querySelector('button[aria-label="Focus control-flow graph"]'), run:graphFocus },
    ];
    const openPanel=(selector:string)=>document.querySelector<HTMLElement>(selector)?.click();
    const historyPanel=<details className="paper-card history-card" open={historyOpen}
      onToggle={event=>setHistoryOpen(event.currentTarget.open)}>
      <summary>Repair history <small>{history.length} events</small></summary>
      {historyOpen && <Suspense fallback={<p role="status">Loading repair history…</p>}>
        <RepairTimeline events={history} current={code} onRestore={snapshot=>restoreDraft(snapshot,true)} onClear={()=>setHistory([])}/>
      </Suspense>}
    </details>;
    return <ProductShell page={page} connection={connection} execution={worker} refresh={refreshConnections} commands={commands} settings={<section className="draft-settings">
      <label><input type="checkbox" checked={draftEnabled} onChange={event=>toggleDraft(event.target.checked)}/>
        Save source and authored expectations on this browser</label>
      <p>Recovery is optional. Saved drafts stay in this browser and require fresh analysis.</p>
      {recoverable && <button type="button" onClick={()=>restoreDraft(recoverable)}>Restore saved source draft</button>}
      {draftEnabled && <button type="button" onClick={()=>toggleDraft(false)}>
        Clear saved draft</button>}
    </section>}>
      {page === "home" && <Suspense fallback={<WorkspaceSkeleton layout="home" label="Loading homepage" />}><Landing /></Suspense>}
      {page === "missing" && <section className="missing-page"><h1>This page could not be found</h1><Link to="home">Return to IntentForge</Link></section>}
      {page !== "home" && page !== "missing" && <>
      {workspaceAlert && <div className="offline-banner" role="status">{workspaceAlert}
        <button type="button" onClick={()=>setWorkspaceAlert("")}>Dismiss</button></div>}
      {error && <div className="error-banner" role="alert">{error}<button type="button" onClick={() => setError(null)} aria-label="Dismiss error"><X /></button></div>}
      {!checking && !health && <div className="offline-banner" role="status">The backend is offline. You can keep editing or browse examples.
        <button type="button" onClick={refreshConnections}>Retry connection</button></div>}
      </>}
      <div className="product-workspace" data-workspace={page} style={{
        "--source-size": `${layout.size}fr`, "--result-size": `${100 - layout.size}fr`,
        "--evidence-size": `${evidenceLayout.size}fr`, "--graph-size": `${100 - layout.size - evidenceLayout.size}fr`,
      } as React.CSSProperties}>
        {page !== "home" && page !== "missing" && page !== "examples" && <>
        {page === "compiler" && <section className="paper-card compiler-commands" aria-label="Compiler commands">
          <span className="command-file"><FileCode size={17} aria-hidden="true"/> <span>File</span><code>{fullC ? "main.c" : "main.mc"}</code></span>
          {languageControl}
          <div className="command-actions">{sourceActions}</div>
          <span className="engine-label">{fullC ? "Clang · Analysis only" : "IntentForge Engine"}</span>
        </section>}
        <section className="source-column">
          {page !== "compiler" && <div className="source-topline"><h2>Source Code</h2>{languageControl}</div>}
          <FocusRegion label="Source editor">{action=>sourceWorkspace(<><CopyControl text={code} label="Copy source code"/>{action}</>)}</FocusRegion>
          <Splitter label="Resize source panel" layout={layout}/>
        </section>
        {page === "compiler" && <><div className="compiler-result-slot">
          {fullC ? clangControls : <CompileResult analysis={analysis} diagnostics={diagnostics} busy={busy} focus={focusDiagnostic}
            onFix={() => void run("correct")} onInspect={selectTab} correction={!!correction}
            technical={<AnalysisPanel analysis={analysis} correction={correction} selected={selected} />} />}
        </div>
        <section className="paper-card compiler-inspector" aria-label="Explore Analysis">
          {fullC ? <><ClangEvidence analysis={cResult} focus={focusClang} /><SharedEvidence key={JSON.stringify([language,standard,code])}
            code={code} language="c" standard={standard} discovering={clang===null} focus={focusClang} /></> : <>
            <InspectorTabs active={active} onChange={selectTab} count={diagnostics.length} product />
            <div id="inspector-content" key={active} className="product-inspector-body enter" role="tabpanel" aria-labelledby={`tab-${tabs.indexOf(active)}`} tabIndex={0}>
              {active === "Overview" && <Overview analysis={analysis} program={program?.program_analysis ?? null} code={code} locate={locate} />}
              {active === "Tokens" && (tokenLoading ? <p>Loading tokens…</p> : <TokenInspector tokens={tokens} analysis={analysis} locate={locate} />)}
              {active === "AST" && <ASTView ast={analysis?.ast ?? null} onLocate={locate} />}
              {active === "Symbol Table" && <SymbolTableView symbols={analysis?.symbols ?? null} />}
              {active === "Diagnostics" && <DiagnosticList diagnostics={diagnostics} onSelect={focusDiagnostic} analyzed={!!analysis} />}
              {active === "Corrections" && <><CorrectionPanel editorial result={correction} options={correctionOptions}
                onApplyCode={applyCode} onValidateCustom={validateCustomCode} />
                {!correction && <button type="button" disabled={!!busy || !!analysis?.syntax.success}
                  onClick={() => void run("correct")}>Find compiler fixes</button>}</>}
            </div>
          </>}
        </section></>}
        </>}
        <div className="route-layer">
        <div className="intention-slot" hidden={page !== "intention"}>
          <IntentionWorkspace visible={page === "intention"} code={code} fullC={fullC} functions={functions.filter(fn => ["int","bool"].includes(fn.result))}
            expected={expected} execution={execution} waitForExecution={waitForExecution} onApply={applyIntention} onEvidence={setGuided} onVerification={setVerification}
            restored={restored} onDraft={setIntentionDraft} onPreview={setPreview} onHistory={recordHistory}
            onLocate={locate} onTests={(rows,entry) => setResearchTests({rows,entry})} />
          {page==="intention" && historyPanel}
        </div>
        <div className="research-slot" hidden={page !== "research"}>
          {(page === "research" || visitedResearch) && <Suspense fallback={<WorkspaceSkeleton layout="research" label="Loading research workspace"/>}><ResearchWorkspace sourceLine={sourceLine} visible={page === "research"} code={code} fullC={fullC} compiler={analysis} program={guided ?? program}
            entry={researchTests.entry} expected={researchTests.rows} verification={verification} onCompiler={() => void run("analyze")} locate={locate} execution={worker} workerReady={Boolean(health) && execution?.status==="available"} evidenceLayout={evidenceLayout} onTraceSpan={setTraceSpan} onLoadCase={lesson=>{if(dirty)setPendingExample(lesson);else loadExample(lesson);}} /></Suspense>}
          {page === "research" && <div className="research-source-evidence">
            <section className="paper-card"><h2>Program Evidence</h2><dl className="flow-facts">
              <dt>Compiler checks</dt><dd>{analysis?.success ? "Passed" : analysis ? "Issues" : "Pending"}</dd>
              <dt>Behavioral verification</dt><dd>{worker}</dd></dl>
              <Link to="intention">View detailed evidence</Link></section>
            {history.length>0 && historyPanel}
            <section className="paper-card"><h2>Expected Behavior</h2>
              {researchTests.rows.length > 0 ? <div className="table-scroll"><table><thead><tr><th>Inputs</th><th>Expected output</th></tr></thead>
                <tbody>{researchTests.rows.map((row,index) => <tr key={index}><td><code>{JSON.stringify(row.args)}</code></td>
                  <td><code>{String(row.expected_return)}</code></td></tr>)}</tbody></table></div> : <p>No supplied cases.</p>}
            </section>
          </div>}
        </div>
        {page === "examples" && <Suspense fallback={<WorkspaceSkeleton layout="learn" label="Loading example library" />}><ExamplesWorkspace load={example => {
          if (dirty) setPendingExample(example); else loadExample(example);
        }} /></Suspense>}
        </div>
      </div>
      {pendingExample && <dialog className="product-dialog" ref={(node) => { if (node && !node.open) node.showModal(); }}
        onClose={() => setPendingExample(null)} aria-label="Replace edited source">
        <h2>Replace your edited source?</h2><p>Copy your changes before replacing the current buffer with {pendingExample.name}.</p>
        <form method="dialog" className="action-row"><button type="submit">Cancel</button>
          <button className="primary" type="button" onClick={() => loadExample(pendingExample)}>Load Example</button></form>
      </dialog>}
      {page !== "home" && page !== "missing" && <footer className="product-footer"><span role="status">{notice}</span>
        <span>{fullC ? "Full C · analysis only" : worker}</span></footer>}
    </ProductShell>;
  }

  return (
    <main className="app-shell">
      <Toolbar
        health={health}
        analysis={analysis}
        checking={checking}
        busy={busy}
        fullC={fullC}
        analyzeUnavailable={fullC && clang?.status !== "available"}
        onAnalyze={() => void run("analyze")}
        onCorrect={() => void run("correct")}
        onReset={() => {
          changeSource(fullC ? "int main(void) { return 0; }\n" : DEFAULT_CODE);
          setAnalysis(null);
          setCorrection(null);
          setCorrectionOptions(null);
          setTokens(null);
          setSelected(null);
          setNotice("Default example restored.");
        }}
        onRetry={() => void refreshHealth()}
      />
      <div className="workspace-heading">
        <div>
          <span className="section-label">WORKSPACE</span>
          <label className="language-picker">Language <select value={language} onChange={(event) => {
            changeSource(current.current);
            setLanguage(event.target.value === "clang" ? "clang" : "mini");
            setActive("Diagnostics");
            setNotice("Language changed. Analyze to refresh results.");
          }}>
            <option value="mini">Mini-C</option><option value="clang">C / Clang</option>
          </select></label>
        </div>
        <ClassicAppearance/>
        {!fullC && <a href="#demo-examples" onClick={() => {
          const panel = document.getElementById("demo-examples");
          if (panel instanceof HTMLDetailsElement) panel.open = true;
        }}>Explore demo examples</a>}
      </div>
      {error && (
        <div role="alert" className="error-banner">
          <span>{error}</span>
          <button onClick={() => setError(null)} aria-label="Dismiss error">
            <X />
          </button>
        </div>
      )}
      <div className="workbench">
        {sourceWorkspace()}
        {fullC ? clangControls : <AnalysisPanel analysis={analysis} correction={correction} selected={selected} />}
      </div>
      {fullC ? <ClangEvidence analysis={cResult} focus={focusClang} /> : <section className="inspector">
        <InspectorTabs
          active={active}
          onChange={selectTab}
          count={diagnostics.length}
        />
        <div
          className="inspector-body"
          id="inspector-content"
          role="tabpanel"
          aria-labelledby={`tab-${tabs.indexOf(active)}`}
          tabIndex={0}
        >
          {busy ? (
            <div className="empty loading">
              <strong>
                {busy === "correct"
                  ? "Requesting validated corrections…"
                  : "Analyzing source…"}
              </strong>
              <span>Waiting for the compiler backend</span>
            </div>
          ) : active === "Tokens" ? (
            tokenLoading ? (
              <div className="empty">Loading backend tokens…</div>
            ) : (
              <TokenTable tokens={tokens} />
            )
          ) : active === "AST" ? (
            <ASTView ast={analysis?.ast ?? null} />
          ) : active === "Symbol Table" ? (
            <SymbolTableView symbols={analysis?.symbols ?? null} />
          ) : active === "Intention" ? (
            <IntentionPanel code={code} onApply={applyIntention} />
          ) : active === "Corrections" ? (
            <CorrectionPanel result={correction} options={correctionOptions} onApplyCode={applyCode} onValidateCustom={validateCustomCode} />
          ) : (
            <DiagnosticList
              diagnostics={diagnostics}
              onSelect={focusDiagnostic}
              analyzed={!!analysis}
            />
          )}
        </div>
      </section>}
      <SharedEvidence key={JSON.stringify([language, standard, code])} code={code}
        language={fullC ? "c" : "mini-c"} standard={standard} discovering={fullC && clang === null} focus={focusClang} />
      {!fullC && <>
        <Phase12Demo onLoad={changeSource} />
        <InteractiveBehavior code={code} functions={Array.isArray(analysis?.ast?.functions)
          ? analysis.ast.functions.filter((fn) => fn.return_type === "int" || fn.return_type === "bool").map((fn) => fn.name)
          : []} onNavigate={(span) => {
          editor.current?.revealLineInCenter(span.start.line);
          editor.current?.setPosition({ lineNumber: span.start.line, column: span.start.column });
          editor.current?.focus();
        }} onApply={applyIntention} />
        <BehaviorDemo code={code} onLoad={changeSource} />
      </>}
      <footer className="statusbar">
        <span role="status" aria-label="Compiler status" aria-live="polite">
          {notice}
        </span>
        <span>{fullC ? "C / Clang" : "Mini-C language"} / Compiler Workbench</span>
      </footer>
    </main>
  );
}
