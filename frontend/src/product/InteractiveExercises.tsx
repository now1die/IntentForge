import { useEffect, useRef, useState } from "react";
import { CodeEditor } from "../components/LazyCodeEditor";
import { analyzeCode, analyzeIntention, getExecutionCapability, inspectProgram, verifyBehavior } from "../services/api";
import type { Lesson } from "./Examples";
import { exercises, type Exercise } from "./exercises";

const progressKey="intentforge.learning-progress.v1";
function readProgress():string[] {
  try {
    const raw=localStorage.getItem(progressKey);
    if (!raw || raw.length>1024) return [];
    const values:unknown=JSON.parse(raw);
    return Array.isArray(values) ? exercises.filter(exercise=>values.includes(exercise.id)).map(exercise=>exercise.id) : [];
  } catch {return [];}
}

function Practice({ exercise, mark, load }: {exercise:Exercise;mark:(id:string)=>void;load:(lesson:Lesson)=>void}) {
  const [source,setSource]=useState(exercise.source);
  const [answer,setAnswer]=useState("");
  const [hints,setHints]=useState(0);
  const [feedback,setFeedback]=useState<{type:"success"|"retry"|"unavailable";text:string}|null>(null);
  const [busy,setBusy]=useState(false);
  const request=useRef<AbortController|null>(null);
  const editing=exercise.check==="compile" || exercise.check==="repair";
  useEffect(()=>()=>request.current?.abort(),[]);
  function change(value:string) {request.current?.abort();setSource(value);setFeedback(null);setBusy(false);}
  async function check() {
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
        if (!compiled.success) {
          const issue=[...compiled.lexical.errors,...compiled.syntax.errors,...compiled.semantic.errors][0];
          setFeedback({type:"retry",text:issue ? `Compiler · ${issue.message}` : "The compiler reported an issue."});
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
        if (capability.status!=="available") {
          setFeedback({type:"unavailable",text:"Analysis-only mode. The private Mini-C worker is needed to grade observed behavior; use the authored explanation to continue learning."});
          return;
        }
        const result=await verifyBehavior({source,entry_point:exercise.entry,engine_version:13,
          vectors:exercise.cases?.map(row=>({arguments:row.args,expected:row.expected_return}))},signal);
        const original=result.original;
        if (!original) {setFeedback({type:"unavailable",text:result.availability.detail});return;}
        matched=exercise.check==="observation" ? original.observations.length>0 && String(original.observations[0].actual)===answer
          : original.status==="MATCHES_SUPPLIED_TESTS";
        detail=original.execution?.issue?.message ?? (original.observations.length ?
          original.observations.map(row=>`Observed ${row.actual}, expected ${row.vector.expected}`).join(". ") : "No observed output.");
      }
      if (!signal.aborted) {
        setFeedback({type:matched?"success":"retry",text:detail});
        if (matched) mark(exercise.id);
      }
    } catch(failure) {
      if (!signal.aborted) setFeedback({type:"unavailable",text:(failure as Error).message});
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }
  return <article className="paper-card active-exercise">
    <h3>{exercise.title}</h3><p>{exercise.task}</p>
    {editing ? <div className="exercise-editor"><CodeEditor code={source} onChange={change} editorial/></div>
      : <pre className="lesson-code"><code>{source}</code></pre>}
    {exercise.options && <fieldset><legend>Choose an answer</legend>{exercise.options.map(option=><label key={option}>
      <input type="radio" name="exercise-answer" value={option} checked={answer===option} onChange={()=>{setAnswer(option);setFeedback(null);}}/>{option}
    </label>)}</fieldset>}
    {exercise.cases && <p>Supplied examples · {exercise.cases.map(row=>`(${row.args.join(", ")}) → ${row.expected_return}`).join(" · ")}</p>}
    <div className="action-row">
      <button type="button" className="primary" disabled={busy || !!exercise.options && !answer} onClick={()=>void check()}>
        {busy?"Checking…":"Check exercise"}</button>
      <button type="button" disabled={hints===exercise.hints.length} onClick={()=>setHints(hints+1)}>Reveal hint</button>
      <button type="button" onClick={()=>load({name:exercise.title,description:exercise.task,topic:exercise.chapter,source,level:"Beginner",
        route:exercise.check==="cfg"?"research":exercise.entry?"intention":"compiler",entry:exercise.entry,tests:exercise.cases})}>Open in workspace</button>
    </div>
    {!!hints && <ol>{exercise.hints.slice(0,hints).map(hint=><li key={hint}>{hint}</li>)}</ol>}
    {feedback && <p key={feedback.type+feedback.text} data-feedback={feedback.type} className="exercise-feedback enter" role="status">
      <strong>{feedback.type==="success"?"Correct":feedback.type==="retry"?"Try again":"Check unavailable"}</strong> · {feedback.text}</p>}
    <details><summary>Authored explanation</summary><p>{exercise.explanation}</p></details>
  </article>;
}

export function InteractiveExercises({load}: {load:(lesson:Lesson)=>void}) {
  const [selected,setSelected]=useState(exercises[0].id);
  const [completed,setCompleted]=useState(readProgress);
  const active=exercises.find(row=>row.id===selected)!;
  const chapters=[...new Set(exercises.map(row=>row.chapter))];
  useEffect(()=>{
    try {localStorage.setItem(progressKey,JSON.stringify(completed));} catch { /* Practice remains available. */ }
  },[completed]);
  return <section className="exercise-layout" aria-label="Interactive exercise library">
    <nav className="paper-card exercise-index" aria-label="Exercise chapters">
      <p>{completed.length} / {exercises.length} exercises completed</p>
      {chapters.map(chapter=><section key={chapter}><h4>{chapter}</h4>{exercises.filter(row=>row.chapter===chapter).map(row=>
        <button key={row.id} aria-current={selected===row.id?"true":undefined} type="button" onClick={()=>setSelected(row.id)}>
          {row.title}{completed.includes(row.id) && <small>Completed</small>}</button>)}</section>)}
      <button type="button" disabled={!completed.length} onClick={()=>{if(window.confirm("Clear local learning progress?"))setCompleted([]);}}>
        Reset learning progress</button>
    </nav>
    <Practice key={active.id} exercise={active} load={load} mark={id=>setCompleted(rows=>rows.includes(id)?rows:[...rows,id])}/>
  </section>;
}
