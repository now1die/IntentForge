import { WorkspaceSkeleton } from "./WorkspaceSkeleton";
import { CopyControl } from "./WorkspaceControls";
import { useReducedMotion } from "./motion";
import { lazy, Suspense, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, BookOpen, Code, MagnifyingGlass, Target } from "@phosphor-icons/react";
import { authoredDemos } from "../components/Phase12Demo";
import { DEFAULT_CODE, examples } from "../constants/examples";
import type { ExampleCase } from "./Intention";

export type Lesson = { name:string; description:string; topic:string; level:"Beginner"|"Intermediate"|"Advanced";
  source:string; route:"compiler"|"intention"|"research"; entry?:string; tests?:ExampleCase[] };
const demos = authoredDemos;
const checks = (rows: (number | boolean)[][]): ExampleCase[] => rows.map(row => ({args:row.slice(0,-1),expected_return:row[row.length-1]}));

export const lessons: Lesson[] = [
  {name:"A correct program", description:"Compile a program and follow its conditional return.", topic:"Compiler", level:"Beginner", source:DEFAULT_CODE,route:"compiler"},
  {name:"Missing semicolon", description:"Locate a syntax diagnostic and review the compiler fix.", topic:"Compiler",level:"Beginner",source:examples["Missing Semicolon"],route:"compiler"},
  {name:"Addition or subtraction?", description:"Use expected sums to constrain a one-operator repair.", topic:"Arithmetic",level:"Beginner",
    source:"int add(int a, int b) {\n    return a - b;\n}",route:"intention",entry:"add",tests:checks([[5,3,8],[10,2,12],[4,7,11]])},
  {name:"An exclusive loop bound",description:"Check what happens at the first index outside an array.",topic:"Arrays & loops",level:"Intermediate",
    source:"int total(int x, int y, int z) {\n    int a[3]; a[0] = x; a[1] = y; a[2] = z;\n    int sum = 0;\n    for (int i = 0; i <= 3; i++) { sum += a[i]; }\n    return sum;\n}",route:"intention",entry:"total",tests:checks([[5,3,8,16],[10,2,12,24],[4,7,-2,9]])},
  {name:"An index needs a contract",description:"Inspect why a physical extent alone cannot establish an intended index.",topic:"Arrays & loops",level:"Intermediate",
    source:demos[4].source,route:"intention",entry:"demo"},
  {name:"A function with two branches",description:"Inspect scoped declarations and the function return paths.",topic:"Functions",level:"Beginner",
    source:"int maximum(int a, int b) {\n    if (a > b) { return a; }\n    return b;\n}",route:"compiler"},
  {name:"Recursive factorial",description:"Trace the base case and the call that reduces the input.",topic:"Functions",level:"Intermediate",
    source:"int factorial(int n) {\n    if (n <= 1) { return 1; }\n    return n * factorial(n - 1);\n}",route:"intention",entry:"factorial",tests:checks([[0,1],[3,6],[5,120]])},
  {name:demos[3].label,description:"Compare distinct changes that fit the same interpolation observations.",topic:"Repair evidence",level:"Advanced",
    source:demos[3].source,route:"intention",entry:"f",tests:demos[3].examples},
  {name:"An empty logical prefix",description:"Give a fixed array scan an explicit result for length zero.",topic:"Arrays & loops",level:"Advanced",
    source:"int total(int n, int x, int y) {\n    int a[2]; a[0] = x; a[1] = y;\n    int sum = a[0];\n    for (int i = 1; i < n; i++) { sum += a[i]; }\n    return sum;\n}",route:"intention",entry:"total",tests:checks([[0,9,4,-8],[1,2,8,2],[2,3,4,7]])},
  {name:"Sentinel collision",description:"Keep −1 as a legitimate value by checking presence explicitly.",topic:"Repair evidence",level:"Intermediate",
    source:demos[2].source,route:"intention",entry:"demo",tests:demos[2].examples},
];

const levels = ["Beginner","Intermediate","Advanced"] as const;

const learningSteps = [
  { name:"Understand the program", description:"Read the source and follow its return paths.", lesson:0 },
  { name:"Analyze compiler errors", description:"Find the diagnostic and review the proposed fix.", lesson:1 },
  { name:"Detect behavioral mismatches", description:"Compare the return value with supplied outcomes.", lesson:2 },
  { name:"Review suggested repairs", description:"Inspect a local edit before deciding whether to apply it.", lesson:9 },
  { name:"Inspect technical evidence", description:"Compare candidates that agree on the supplied examples.", lesson:7 },
];

function CodePreview({ source, expanded = false }: { source: string; expanded?: boolean }) {
  const lines = source.trimEnd().split("\n");
  return <pre className="lesson-code" tabIndex={0}><code>{(expanded ? lines : lines.slice(0,4)).map((line,index)=>
    <span className="lesson-line" key={index}><span aria-hidden="true" className="line-number">{index+1}</span>
      <span>{line.split(/(\/\/.*|\b(?:int|float|char|bool|void|if|else|for|while|return|break|continue)\b|\b(?:\d+|true|false)\b)/g).map((part,i)=>
        i%2 ? <span className={part.startsWith("//") ? "syntax-comment" : /^(?:\d|true$|false$)/.test(part) ? "syntax-value" : "syntax-keyword"} key={i}>{part}</span> : part)}</span></span>)}
  </code></pre>;
}

const InteractiveExercises=lazy(()=>import("./InteractiveExercises").then(module=>({default:module.InteractiveExercises})));

export function ExamplesWorkspace({load}: {load:(example:Lesson)=>void}) {
  const [showExercises,setShowExercises]=useState(false);
  const [search,setSearch] = useState("");
  const [topic,setTopic] = useState("");
  const [level,setLevel] = useState("");
  const [sort,setSort] = useState("recommended");
  const [practice,setPractice] = useState(0);
  const topics = [...new Set(lessons.map(item => item.topic))];
  const results = lessons.filter(item => (!topic || item.topic === topic) && (!level || item.level === level)
    && `${item.name} ${item.description} ${item.topic}`.toLowerCase().includes(search.trim().toLowerCase()));
  if (sort==="title") results.sort((a,b)=>a.name.localeCompare(b.name));
  if (sort==="difficulty") results.sort((a,b)=>levels.indexOf(a.level)-levels.indexOf(b.level));
  const cards = useRef<HTMLDivElement>(null);
  const positions = useRef(new Map<string,{node:HTMLElement; bounds:DOMRect}>());
  const reduced = useReducedMotion();
  useLayoutEffect(() => {
    const container = cards.current;
    if (!container) return;
    const previous = positions.current;
    const next = new Map<string,{node:HTMLElement; bounds:DOMRect}>();
    const animations:Animation[] = [];
    const exits:HTMLElement[] = [];
    for (const card of container.querySelectorAll<HTMLElement>("[data-lesson]")) {
      const key = card.dataset.lesson!;
      const bounds = card.getBoundingClientRect();
      next.set(key,{node:card,bounds});
      if (reduced) continue;
      const old = previous.get(key)?.bounds;
      if (!old) animations.push(card.animate([{opacity:.2,transform:"translateY(7px)"},{opacity:1,transform:"none"}],{duration:210,easing:"ease-out"}));
      else if (old.left!==bounds.left || old.top!==bounds.top) {
        animations.push(card.animate([{transform:`translate(${old.left-bounds.left}px,${old.top-bounds.top}px)`},{transform:"none"}],
          {duration:220,easing:"cubic-bezier(.22,.75,.25,1)"}));
      }
    }
    if (!reduced) {
      const origin = container.getBoundingClientRect();
      for (const [key,{node,bounds}] of previous) {
        if (next.has(key)) continue;
        const ghost = node.cloneNode(true) as HTMLElement;
        ghost.removeAttribute("data-lesson");
        ghost.setAttribute("aria-hidden","true");
        ghost.inert = true;
        ghost.classList.add("lesson-exit");
        Object.assign(ghost.style,{left:`${bounds.left-origin.left}px`,top:`${bounds.top-origin.top}px`,width:`${bounds.width}px`});
        container.append(ghost);
        exits.push(ghost);
        const animation = ghost.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateY(7px)"}],{duration:145,easing:"ease-in",fill:"both"});
        animation.onfinish=()=>ghost.remove();
        animations.push(animation);
      }
    }
    positions.current=next;
    return ()=>{
      animations.forEach(animation=>animation.cancel());
      exits.forEach(ghost=>ghost.remove());
    };
  },[search,topic,level,sort,reduced]);
  return <>
    <details className="paper-card exercise-entrance" open={showExercises} onToggle={event=>setShowExercises(event.currentTarget.open)}>
      <summary>Interactive exercises</summary>
      {showExercises && <Suspense fallback={<WorkspaceSkeleton layout="learn" label="Loading interactive exercises…"/>}><InteractiveExercises load={load}/></Suspense>}
    </details>
    <section className="paper-card example-filters" aria-label="Filter examples">
      <label><span><MagnifyingGlass size={17} /> Search examples</span><input type="search" value={search} onChange={event => setSearch(event.target.value)}
        placeholder="Search by concept or title" /></label>
      <label>Topic<select aria-label="Topic" value={topic} onChange={e => setTopic(e.target.value)}><option value="">All topics</option>
        {topics.map(item => <option key={item}>{item}</option>)}</select></label>
      <label>Difficulty<select aria-label="Difficulty" value={level} onChange={e => setLevel(e.target.value)}><option value="">All levels</option>
        {levels.map(item => <option key={item}>{item}</option>)}</select></label>
      <label>Sort by<select value={sort} onChange={event=>setSort(event.target.value)}>
        <option value="recommended">Recommended</option><option value="difficulty">Difficulty</option><option value="title">Title</option>
      </select></label>
    </section>
    <div className="learning-layout">
      <section aria-label="Example library"><h2 className="library-heading">Examples Library <span>({results.length})</span></h2>{!results.length && <div className="workspace-empty"><p role="status">No examples match these filters.</p>
        <button type="button" onClick={()=>{setSearch("");setTopic("");setLevel("");}}>Clear filters</button></div>}
        <div className="lesson-cards" ref={cards}>{results.map(item => <article className="paper-card lesson-card" key={item.name} data-lesson={item.name}>
          <div className="lesson-meta"><span><code>{String(lessons.indexOf(item)+1).padStart(2,"0")}</code> {item.topic}</span><span className="p14-badge">{item.level}</span></div>
          <h2>{item.name}</h2><p>{item.description}</p>
          <div className="lesson-preview"><CodePreview source={item.source}/></div>
          <details className="lesson-details"><summary>Preview source</summary><CodePreview source={item.source} expanded/>
            <div className="lesson-expanded"><span>{item.route==="compiler"?"Compiler":"Intention"}</span>
              <CopyControl label={`Copy full source for ${item.name}`} text={item.source}/>
            </div>
            {!!item.tests?.length && <div className="table-scroll"><table><caption>Supplied examples</caption>
              <thead><tr><th>Inputs</th><th>Expected</th></tr></thead><tbody>{item.tests.map((test,index)=>
                <tr key={index}><td><code>{JSON.stringify(test.args)}</code></td><td>{String(test.expected_return)}</td></tr>)}</tbody>
            </table></div>}
          </details>
          <span className="preview-length">{Math.min(4,item.source.trimEnd().split("\n").length)} of {item.source.trimEnd().split("\n").length} lines shown</span>
          <button type="button" onClick={() => load(item)} aria-label={`Try Example: ${item.name}`}>Try Example <ArrowRight size={17} /></button>
        </article>)}</div>
      </section>
      <aside className="paper-card guided-learning"><h2><BookOpen /> Guided Learning</h2>
        <ol>{learningSteps.map((step,index) =>
          <li key={step.name}><button type="button" onClick={() => load(lessons[step.lesson])}>
            <span className="learning-number" aria-hidden="true">{index+1}</span>
            <span><strong>{step.name}</strong><small>{step.description}</small></span>
          </button></li>)}</ol>
        <section className="practice-destination">
          <h3>Use an example with</h3>
          <label><span className="sr-only">Practice example</span><select value={practice} onChange={event=>setPractice(Number(event.target.value))}>
            {lessons.map((lesson,index)=><option value={index} key={lesson.name}>{lesson.name}</option>)}
          </select></label>
          <button type="button" onClick={()=>load({...lessons[practice],route:"compiler"})}><Code size={16}/> Compiler <ArrowRight size={14}/></button>
          <button type="button" onClick={()=>load({...lessons[practice],route:"intention"})}><Target size={16}/> Intention <ArrowRight size={14}/></button>
        </section>
      </aside>
    </div>
  </>;
}
