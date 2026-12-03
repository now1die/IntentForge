import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, BracketsCurly, Check, GithubLogo, Pause, Play, Repeat } from "@phosphor-icons/react";
import { Link } from "./routes";
import { repository } from "./Shell";
import { useReducedMotion, watchFrame } from "./motion";
import "./landing.css";

const Particles = lazy(() => import("./Particles"));
const original = "int add(int a, int b) {\n    return a - b;\n}";
const proposed = original.replace("a - b","a + b");
const stages = ["Source code","Compiler analysis","Intention mismatch","Repair proposal","Explicit review","Behavioral verification"];
const capabilities = [
  ["Compiler Analysis", "Inspect lexical, syntax and semantic checks."],
  ["Intention Detection", "Compare actual behavior with your expectations."],
  ["Specification-Guided Repair", "Review compiler-checked repair candidates."],
  ["Behavioral Verification", "Evaluate supplied tests with the private Mini-C worker."],
];
const steps = ["Source","Compiler","Expectations","Candidate","Review","Verification"];
const illustrations = [
  { title: "Compiler analysis", description: "See the exact syntax, type, or binding behind a diagnostic.", preview: "source → tokens → AST" },
  { title: "Intention detection", description: "Compare a program's behavior with the outcomes you supply.", preview: "expected: 5     observed: −1" },
  { title: "Semantic reasoning", description: "Examine control flow, reaching definitions, and function relationships.", preview: "entry → condition → return" },
  { title: "Specification-guided repair", description: "Review local edits supported by examples or an explicit expression.", preview: "return a − b;  →  return a + b;" },
  { title: "Behavioral verification", description: "Observe supplied tests in an optional private Mini-C worker.", preview: "input → interpreter → observed output" },
  { title: "Research and evaluation", description: "Compare frozen cohorts, historical profiles, and recorded reasoning.", preview: "cohort → engine → measured recovery" },
];
const chapters: { to:keyof typeof destinationsForPreview; title:string; text:string }[] = [
  { to:"compiler", title:"Analyze the source", text:"Read tokens, inspect the syntax tree, and jump from a diagnostic to the source line." },
  { to:"intention", title:"Describe expected behavior", text:"Choose a function and add concrete inputs and return values to constrain the repair." },
  { to:"research", title:"Follow the evidence", text:"Trace real control-flow edges, inspect candidate evidence, and compare engine profiles." },
  { to:"examples", title:"Start with a working example", text:"Open a lesson with its source, entry point, and relevant expectations already filled in." },
];
const destinationsForPreview = { compiler:"Compiler", intention:"Intention", research:"Research Lab", examples:"Learn" };

function ExampleDemo() {
  const [stage,setStage] = useState(0);
  const [playing,setPlaying] = useState(false);
  const [approved,setApproved] = useState(false);
  const [sourceOverride,setSourceOverride] = useState<boolean | null>(null);
  const showProposed=sourceOverride ?? approved;
  const reduced = useReducedMotion();
  const allowed = approved ? 5 : 4;
  useEffect(() => {
    if (!playing || stage >= allowed) {
      if (playing) setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setStage(stage+1), reduced ? 3000 : 2250);
    return () => clearTimeout(timer);
  }, [playing,stage,allowed,reduced]);
  const reset = () => {setStage(0);setApproved(false);setSourceOverride(null);setPlaying(false);};
  return <section id="walkthrough" className="landing-demo reveal" aria-labelledby="walkthrough-title">
    <div className="landing-heading"><span className="technical-label">Interactive walkthrough</span>
      <h2 id="walkthrough-title">One operator. Two outcomes.</h2>
      <p>Walk through a small repair, from the first compiler check to the decision to apply it.</p></div>
    <div className="demo-frame">
      <div className="demo-caption"><span><i /> Illustrative walkthrough</span><small>Separate from your workbench</small></div>
      <div className="demo-stages" role="group" aria-label="Walkthrough stages">
        {stages.map((item,i) => <button key={item} type="button" disabled={i>allowed} aria-current={i===stage?"step":undefined}
          onClick={()=>{setPlaying(false);setStage(i);}} title={item}>{String(i+1).padStart(2,"0")} <span>{item}</span></button>)}
      </div>
      <div className="demo-content">
        <div className="demo-file">
          <div className="demo-file-bar"><span>add.mc</span><button type="button" onClick={()=>setSourceOverride(!showProposed)}>{showProposed ? "Original source" : "Proposed source"}</button></div>
          <pre key={String(showProposed)}><code>{showProposed ? proposed : original}</code></pre>
        </div>
        <div className="demo-result enter" key={stage}>
          <h3>{stages[stage]}</h3>
          {stage===0 && <p>The function uses subtraction. The intended contract is the sum of two integers.</p>}
          {stage===1 && <><p>Both addition and subtraction are valid expressions for these inputs.</p>
            <ul className="demo-checks">{["Lexical analysis","Syntax analysis","Semantic analysis"].map(term=><li key={term}><Check size={16} />{term} · passes in this example</li>)}</ul></>}
          {stage===2 && <><p>For inputs 2 and 3, the subtraction returns −1. The supplied expectation is 5.</p><code>2 − 3 = −1</code></>}
          {stage===3 && <><p>The examples support replacing the subtraction operator with addition.</p>
            <div className="demo-diff"><code>− return a - b;</code><code>+ return a + b;</code></div></>}
          {stage===4 && <><p>Review the original and proposed expression before applying the illustrative edit.</p>
            <div className="demo-diff"><code>− return a - b;</code><code>+ return a + b;</code></div>
            {approved ? <p role="status">Example change approved.</p> : <button className="primary" type="button" onClick={()=>{setApproved(true);setSourceOverride(null);setStage(5);}}>Approve example repair</button>}</>}
          {stage===5 && <><p>Illustrative results for the approved edit. Agreement on these tests is limited to these inputs.</p>
            <table className="demo-table"><thead><tr><th>Inputs</th><th>Expected</th><th>Repaired</th></tr></thead>
              <tbody>{[[2,3,5],[5,3,8],[4,7,11]].map(([a,b,out])=><tr key={a}><td>{a}, {b}</td><td>{out}</td><td>{a+b}</td></tr>)}</tbody></table></>}
        </div>
      </div>
      <div className="demo-controls" role="group" aria-label="Walkthrough playback">
        <button type="button" disabled={stage===0} onClick={()=>{setPlaying(false);setStage(stage-1);}}>Previous</button>
        <button type="button" disabled={stage>=allowed} onClick={()=>{setPlaying(false);setStage(stage+1);}}>Next <ArrowRight size={15} /></button>
        <button type="button" disabled={!playing&&stage>=allowed} onClick={()=>setPlaying(!playing)}>{playing?<Pause size={15}/>:<Play size={15}/>} {playing?"Pause":"Play"}</button>
        <button type="button" onClick={reset}><Repeat size={16} /> Replay</button>
      </div>
    </div>
  </section>;
}

function Story() {
  const rail = useRef<HTMLDivElement>(null);
  const [active,setActive] = useState(0);
  useEffect(() => watchFrame(window,"scroll",()=>{
    const parts = rail.current?.querySelectorAll("article");
    if (!parts?.length) return;
    const index=Array.from(parts).reduce((closest,part,i) =>
      Math.abs(part.getBoundingClientRect().top-innerHeight*.42) < Math.abs(parts[closest].getBoundingClientRect().top-innerHeight*.42) ? i : closest,0);
    setActive(index);
  }),[]);
  const chapter=chapters[active];
  return <section className="story-section reveal" id="workspaces" aria-labelledby="story-title">
    <div className="landing-heading"><span className="technical-label">The workspaces</span><h2 id="story-title">Follow the program.<br/>Then follow the evidence.</h2></div>
    <div className="story-grid">
      <div className="story-rail" ref={rail}>{chapters.map((item,i)=><article key={item.to} data-current={i===active}>
        <span className="technical-label">{destinationsForPreview[item.to]}</span><h3>{item.title}</h3><p>{item.text}</p>
        <Link to={item.to} fromPreview>Open {destinationsForPreview[item.to]} <ArrowUpRight size={15}/></Link>
      </article>)}</div>
      <div className="story-preview" aria-label="Illustrative workspace preview">
        <div className="demo-caption"><span><i/> {destinationsForPreview[chapter.to]}</span><small>Workflow preview</small></div>
        <div className="preview-content enter" key={chapter.to}>
          {chapter.to==="compiler" && <><pre>{original}</pre><ul className="demo-checks">{["Tokens","Syntax tree","Scoped symbols"].map(t=><li key={t}><Check size={16}/>{t}</li>)}</ul></>}
          {chapter.to==="intention" && <><p>Expected behavior</p><table className="demo-table"><tbody><tr><th>a</th><th>b</th><th>Expected</th></tr><tr><td>2</td><td>3</td><td>5</td></tr></tbody></table><div className="demo-diff"><code>− return a - b;</code><code>+ return a + b;</code></div></>}
          {chapter.to==="research" && <svg className="preview-graph" viewBox="0 0 390 250" aria-label="Illustrative branch graph">
            <path d="M195 51V94M195 142V160H89V184M195 160H302V184" fill="none" stroke="currentColor" strokeWidth="2"/>
            <rect x="142" y="17" width="106" height="34" rx="6"/><rect x="135" y="95" width="120" height="46" rx="6"/>
            <rect x="33" y="184" width="115" height="43" rx="6"/><rect x="243" y="184" width="115" height="43" rx="6"/>
            <text x="195" y="39">Entry</text><text x="195" y="122">Condition</text><text x="89" y="210">True</text><text x="302" y="210">False</text>
          </svg>}
          {chapter.to==="examples" && <div className="preview-examples">{["Arithmetic","Arrays and loops","Repair evidence"].map(topic=><div key={topic}><BracketsCurly size={17}/>{topic}<ArrowRight size={15}/></div>)}</div>}
        </div>
      </div>
    </div>
  </section>;
}

function WorkflowPreview() {
  return <section className="workflow-preview reveal" aria-labelledby="workflow-preview-title">
    <div className="workflow-copy"><span className="technical-label">Illustrative workflow</span>
      <h2 id="workflow-preview-title">From code to<br/>verified repair.</h2>
      <p>Follow a source change from analysis to evidence and review.</p>
      <Link to="compiler">Explore the Workbench <ArrowRight size={15}/></Link>
    </div>
    <ol>
      <li><div className="workflow-art workflow-source"><pre><code>{original}</code></pre></div><h3>Analyze Code</h3><p>Inspect the source and compiler checks.</p></li>
      <li><div className="workflow-art">
        <svg viewBox="0 0 206 101" aria-label="Illustrative program graph">
          <path d="M103 30v14m0 26v8H55v6m48-6h48v6" pathLength="1"/>
          <rect x="75" y="10" width="56" height="20" rx="4"/><rect x="64" y="44" width="78" height="26" rx="4"/>
          <text x="103" y="23">Entry</text><text x="103" y="61">a − b</text><text x="55" y="96">2 − 3 = −1</text><text x="151" y="96">Expected 5</text>
        </svg></div><h3>Reason About Intention</h3><p>Compare the result with supplied cases.</p></li>
      <li><div className="workflow-art workflow-diff demo-diff"><code>− return a - b;</code><code>+ return a + b;</code></div>
        <h3>Review and Verify</h3><p>Inspect the proposed edit before applying it.</p></li>
    </ol>
  </section>;
}

export default function Landing() {
  const content=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const root=content.current;
    if(!root) return;
    const observer=new IntersectionObserver(entries=>{
      for (const entry of entries) if(entry.isIntersecting) {
        entry.target.setAttribute("data-revealed","true");
        observer.unobserve(entry.target);
      }
    },{rootMargin:"0px 0px -35px 0px",threshold:.08});
    root.querySelectorAll(".reveal").forEach(node=>observer.observe(node));
    return ()=>observer.disconnect();
  },[]);
  return <div className="landing" ref={content}>
    <section className="landing-hero" aria-labelledby="hero-title">
      <div className="landing-hero-copy">
        <p className="technical-label hero-label"><span/> Program intention analysis</p>
        <h1 id="hero-title"><span>Understand what</span><span>code means<span className="hero-stop">.</span></span></h1>
        <p>IntentForge combines compiler analysis, semantic reasoning and behavioral evidence to uncover potential intention mismatches and propose verifiable program repairs.</p>
        <div className="hero-actions"><Link to="compiler" className="launch-link">Launch Workbench <ArrowUpRight size={17}/></Link>
          <a className="quiet-link" href={repository}><GithubLogo size={19}/> View on GitHub</a></div>
      </div>
      <Suspense fallback={<div className="particle-placeholder" aria-hidden="true"/>}><Particles/></Suspense>

    </section>
    <ol className="capability-strip" aria-label="Product capabilities">
      {capabilities.map(([title, description], index)=><li className="reveal" key={title}
        style={{"--stagger":`${index*65}ms`} as React.CSSProperties}>
        <span>{String(index+1).padStart(2,"0")}</span><div><h2>{title}</h2><p>{description}</p></div>
      </li>)}
    </ol>
    <WorkflowPreview/>
    <section className="landing-section" id="capabilities" aria-labelledby="capabilities-title">
      <div className="landing-heading reveal"><span className="technical-label">Capabilities</span><h2 id="capabilities-title">From source to evidence.</h2></div>
      <div className="feature-grid">{illustrations.map((item,i)=><article className="landing-feature reveal" style={{"--stagger":`${(i%3)*75}ms`} as React.CSSProperties} key={item.title}>
        <div className="feature-visual" aria-hidden="true"><div className="feature-dots">{Array.from({length:22},(_,dot)=><i key={dot} style={{"--i":dot,"--z":(dot*(i+3))%13} as React.CSSProperties}/>)}</div><code>{item.preview}</code></div>
        <h3>{item.title}</h3><p>{item.description}</p>
      </article>)}</div>
    </section>
    <Story/>
    <section className="landing-flow reveal" aria-labelledby="flow-title">
      <div className="landing-heading"><span className="technical-label">Repair lifecycle</span><h2 id="flow-title">Evidence at every step.</h2></div>
      <ol>{steps.map((item,i)=><li key={item} style={{"--step":i} as React.CSSProperties}><span>{item}</span></li>)}</ol>
    </section>
    <ExampleDemo/>
    <section className="landing-finish reveal" aria-labelledby="start-workbench-title"><div>
      <h2 id="start-workbench-title">Start with a program.</h2><p>Analyze your code or open an example with ready-to-run inputs.</p></div>
      <Link to="compiler" className="launch-link">Launch Workbench <ArrowUpRight size={17}/></Link>
    </section>
    <footer className="landing-footer"><Link to="home"><BracketsCurly size={23} weight="bold"/> IntentForge</Link>
      <Link to="compiler">Compiler</Link><Link to="research">Research Lab</Link><Link to="examples">Learn</Link>
      <a href={repository}>GitHub <ArrowUpRight size={15}/></a></footer>
  </div>;
}
