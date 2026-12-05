import { useEffect, useRef, useState } from "react";
import type { EditorHandle } from "../components/CodeEditor";
import type { Diagnostic } from "../types/compiler";
import { CodeEditor } from "../components/LazyCodeEditor";
import { analyzeCode, analyzeIntention, getExecutionCapability, inspectProgram, verifyBehavior } from "../services/api";
import type { Lesson } from "./Examples";
import { exercises, type Exercise } from "./exercises";

const progressKey="intentforge.learning-progress.v1";
type Progress = "started" | "attempted" | "completed";
const progressLabels:Record<Progress,string> = {
  started:"In progress", attempted:"Previously attempted", completed:"Completed",
};
function readProgress():Record<string,Progress> {
  try {
    const raw=localStorage.getItem(progressKey);
    if (!raw || raw.length>1024) return {};
    const values=JSON.parse(raw);
    if (!values || typeof values!=="object") return {};
    const saved:Record<string,Progress>={};
    for (const {id} of exercises) {
      const status=Array.isArray(values) ? values.includes(id) && "completed" : values[id];
      if (status==="started" || status==="attempted" || status==="completed") saved[id]=status;
    }
    return saved;
  } catch {return {};}
}

function Practice({ exercise, mark, load, request }: {
  exercise:Exercise;mark:(status:Progress)=>void;load:(lesson:Lesson)=>void;
  request:React.RefObject<AbortController|null>;
}) {
  const [source,setSource]=useState(exercise.source);
  const [answer,setAnswer]=useState("");
  const [hints,setHints]=useState(0);
  const [feedback,setFeedback]=useState<{type:"success"|"retry"|"unavailable";text:string;diagnostic?:Diagnostic}|null>(null);
  const editor=useRef<EditorHandle|null>(null);
  const [editorReady,setEditorReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const editing=exercise.check==="compile" || exercise.check==="repair";
  useEffect(()=>()=>{
    request.current?.abort();
    request.current=null;
  },[request]);
  function change(value:string) {request.current?.abort();setSource(value);setFeedback(null);setBusy(false);mark("started");}
  async function check() {
    mark("attempted");
    if (source.length>24_000) {setFeedback({type:"retry",text:"Use at most 24,000 source characters."});return;}
    request.current?.abort();
    const controller=new AbortController();
    request.current=controller;
    const {signal}=controller;
    setBusy(true);
    try {
      let matched=false, detail="";
      if (editing) {
        const compiled=await analyzeCode(source,signal);
        if (signal.aborted) return;
        if (!compiled.success) {
          const issue=[...compiled.lexical.errors,...compiled.syntax.errors,...compiled.semantic.errors][0];
          setFeedback({type:"retry",text:issue ? `Compiler · ${issue.message}` : "The compiler reported an issue.",diagnostic:issue});
          return;
        }
        if (exercise.check==="compile") {matched=true;detail="Mini-C compiler checks passed.";}
      }
      if (exercise.check==="ast" || exercise.check==="cfg") {
        const inspected=await inspectProgram(source,signal);
        if (exercise.check==="ast") {
          const tree=inspected.nodes.find(row=>row.kind==="ReturnStatement");
          const actual=inspected.nodes.find(row=>row.parent===tree?.id)?.kind;
          matched=actual===answer;
          detail=`Compiler evidence · the return child is ${actual ?? "unavailable"}.`;
        } else {
          const fn=inspected.functions[0];
          const branch=fn?.blocks.find(row=>row.kind==="branch");
          const edges=fn?.edges.filter(edge=>edge.source===branch?.id);
          matched=!!edges && String(edges.length)===answer;
          detail=`CFG evidence · ${edges?.map(edge=>edge.kind).join(" and ") || "unavailable"}.`;
        }
      }
      if (exercise.check==="ambiguity") {
        const analyzed=await analyzeIntention(source,null,"code_only",signal,13);
        matched=exercise.answer===answer && analyzed.compiler_valid;
        detail=`Engine outcome · ${analyzed.finding.replaceAll("_"," ").toLowerCase()}. The choice is checked against the lesson's authored explanation.`;
      }
      if (exercise.check==="repair" || exercise.check==="observation") {
        const capability=await getExecutionCapability(signal);
        if (signal.aborted) return;
        if (capability.status!=="available") {
          setFeedback({type:"unavailable",text:"Analysis-only mode. The private Mini-C worker is needed to grade observed behavior; use the authored explanation to continue learning."});
          return;
        }
        const result=await verifyBehavior({source,entry_point:exercise.entry,engine_version:13,
          vectors:exercise.cases?.map(row=>({arguments:row.args,expected:row.expected_return}))},signal);
        if (signal.aborted) return;
        const original=result.original;
        if (!original) {setFeedback({type:"unavailable",text:result.availability.detail});return;}
        matched=exercise.check==="observation" ? original.observations.length>0 && String(original.observations[0].actual)===answer
          : original.status==="MATCHES_SUPPLIED_TESTS";
        detail=original.execution?.issue?.message ?? (original.observations.length ?
          original.observations.map(row=>`Observed ${row.actual}, expected ${row.vector.expected}`).join(". ") : "No observed output.");
      }
      if (!signal.aborted) {
        setFeedback({type:matched?"success":"retry",text:detail});
        if (matched) mark("completed");
      }
    } catch(failure) {
      if (!signal.aborted) setFeedback({type:"unavailable",text:(failure as Error).message});
    } finally {
      if (request.current===controller) {
        request.current=null;
        setBusy(false);
      }
    }
  }
  return <article className="paper-card active-exercise enter">
    <small>{exercise.challenge ? "Challenge" : "Exercise"} · {exercise.chapter}</small>
    <h3>{exercise.title}</h3><p>{exercise.task}</p>
    {editing ? <div className="exercise-editor"><CodeEditor code={source} onChange={change} diagnostics={feedback?.diagnostic ? [feedback.diagnostic] : undefined}
        onReady={instance=>{editor.current=instance;setEditorReady(true);}} editorial/></div>
      : <pre className="lesson-code"><code>{source}</code></pre>}
    {exercise.options && <fieldset><legend>Choose an answer</legend>{exercise.options.map(option=><label key={option}>
      <input type="radio" name="exercise-answer" value={option} checked={answer===option} disabled={busy}
        onChange={()=>{setAnswer(option);setFeedback(null);mark("started");}}/>{option}
    </label>)}</fieldset>}
    {exercise.cases && <p>Supplied examples · {exercise.cases.map(row=>`(${row.args.join(", ")}) → ${row.expected_return}`).join(" · ")}</p>}
    <div className="action-row">
      <button type="button" className="primary" disabled={busy || !!exercise.options && !answer} onClick={()=>void check()}>
        {busy?"Checking…":"Check exercise"}</button>
      <button type="button" disabled={hints===exercise.hints.length} onClick={()=>{setHints(hints+1);mark("started");}}>
        Reveal hint</button>
      <small>{exercise.hints.length-hints===1 ? "1 hint left" : `${exercise.hints.length-hints} hints left`}</small>
      <button type="button" onClick={()=>load({name:exercise.title,description:exercise.task,topic:exercise.chapter,source,level:"Beginner",
        route:exercise.check==="cfg"?"research":exercise.entry?"intention":"compiler",entry:exercise.entry,tests:exercise.cases})}>Open in workspace</button>
    </div>
    {!!hints && <ol>{exercise.hints.slice(0,hints).map(hint=><li key={hint} className="enter">{hint}</li>)}</ol>}
    {feedback && <p key={feedback.type+feedback.text} data-feedback={feedback.type} className="exercise-feedback enter" role="status" aria-label="Exercise feedback">
      <strong>{feedback.type==="success"?"Correct":feedback.type==="retry"?"Try again":"Check unavailable"}</strong> · {feedback.text}</p>}
    {feedback?.diagnostic && <button type="button" className="enter" disabled={!editorReady} onClick={()=>{
      const diagnostic=feedback.diagnostic;
      if (!diagnostic || !editor.current?.getModel()) return;
      editor.current.setPosition({lineNumber:diagnostic.line,column:diagnostic.column});
      editor.current.revealLineInCenter(diagnostic.line,1);
      editor.current.focus();
    }}>Go to source line {feedback.diagnostic.line}</button>}
    <details><summary>Authored explanation</summary><p className="enter">{exercise.explanation}</p></details>
  </article>;
}

export function InteractiveExercises({load}: {load:(lesson:Lesson)=>void}) {
  const [selected,setSelected]=useState(exercises[0].id);
  const [progress,setProgress]=useState(readProgress);
  const request=useRef<AbortController|null>(null);
  const completed=Object.values(progress).filter(status=>status==="completed").length;
  const active=exercises.find(row=>row.id===selected)!;
  const chapters=[...new Set(exercises.map(row=>row.chapter))];
  useEffect(()=>{
    try {localStorage.setItem(progressKey,JSON.stringify(progress));} catch { /* Practice remains available. */ }
  },[progress]);
  return <section className="exercise-layout" aria-label="Interactive exercise library">
    <nav className="paper-card exercise-index" aria-label="Exercise chapters">
      <p>{completed} / {exercises.length} exercises completed</p>
      {chapters.map(chapter=><section key={chapter}><h4>{chapter}</h4>{exercises.filter(row=>row.chapter===chapter).map(row=>
        <div className="exercise-index-row" key={row.id}>
          <button aria-describedby={`exercise-progress-${row.id}`} aria-current={selected===row.id?"true":undefined}
            type="button" onClick={()=>setSelected(row.id)}>{row.title}</button>
          <small key={progress[row.id]} className={progress[row.id] ? "enter" : undefined}
            id={`exercise-progress-${row.id}`} data-progress={progress[row.id]}>
            {progressLabels[progress[row.id]] ?? "Not started"}</small>
        </div>)}</section>)}
      <button type="button" disabled={!Object.keys(progress).length} onClick={()=>{
        if (!window.confirm("Clear local learning progress?")) return;
        request.current?.abort();
        setProgress({});
      }}>
        Reset learning progress</button>
    </nav>
    <Practice key={active.id} exercise={active} load={load} request={request} mark={status=>setProgress(rows=>{
      const previous=rows[active.id];
      if (previous==="completed" || previous===status || (previous && status==="started")) return rows;
      return {...rows,[active.id]:status};
    })}/>
  </section>;
}
