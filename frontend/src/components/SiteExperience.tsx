import {
  ArrowRight,
  ArrowUpRight,
  BracketsCurly,
  Code,
  GitBranch,
  ShieldCheck,
  TerminalWindow,
} from "@phosphor-icons/react";

type SiteExperienceProps = {
  onAnalyze: () => void;
};

const features = [
  {
    icon: BracketsCurly,
    title: "Compiler-backed understanding",
    description:
      "Inspect syntax trees, tokens, symbols, and source-located diagnostics from the same Mini-C compiler that powers the workbench.",
  },
  {
    icon: ShieldCheck,
    title: "Repairs you can review",
    description:
      "Compare proposed edits with the original source, validate custom changes, and decide explicitly what makes it back into your code.",
  },
  {
    icon: GitBranch,
    title: "Intention-aware analysis",
    description:
      "Supply requirements and typed examples to explore bounded repair candidates with their evidence and assumptions in view.",
  },
];

const steps = [
  {
    number: "01",
    title: "Bring your source",
    description: "Start with the included Mini-C example or edit the source directly in the workbench.",
  },
  {
    number: "02",
    title: "Inspect the evidence",
    description: "Run compiler analysis and move between diagnostics, tokens, the AST, symbols, and intention evidence.",
  },
  {
    number: "03",
    title: "Review every change",
    description: "Evaluate correction options, inspect the diff, and apply a candidate only when you approve it.",
  },
];

export function SiteHeader() {
  return (
    <header className="site-header">
      <a className="site-logo" href="#top" aria-label="IntentForge home">
        <span className="site-logo-mark"><BracketsCurly size={20} weight="bold" /></span>
        <span>IntentForge</span>
      </a>
      <nav className="site-nav" aria-label="Main navigation">
        <a href="#features">Features</a>
        <a href="#how-it-works">How it works</a>
        <a href="#developers">Developers</a>
      </nav>
      <a className="site-nav-cta" href="#workspace">Open workbench <ArrowUpRight size={15} /></a>
    </header>
  );
}

export function SiteHero({ onAnalyze }: SiteExperienceProps) {
  return (
    <section className="site-hero" id="top">
      <div className="hero-grid" aria-hidden="true" />
      <div className="hero-content">
        <span className="hero-eyebrow"><span className="eyebrow-line" /> Compiler reasoning for real code</span>
        <h1>Understand code.<br /><span>Repair with evidence.</span></h1>
        <p className="hero-description">
          IntentForge brings compiler analysis and intention-aware repair into one reviewable workspace. Find what the compiler sees, explore what the code might mean, and keep every change in your hands.
        </p>
        <div className="hero-actions">
          <a className="hero-primary" href="#workspace">Open the workbench <ArrowRight size={17} /></a>
          <button className="hero-secondary" onClick={() => {
            onAnalyze();
            document.getElementById("workspace")?.scrollIntoView({ behavior: "smooth" });
          }}><Code size={17} /> Analyze the example</button>
        </div>
        <div className="hero-note"><span className="hero-note-dot" /> Mini-C workbench · C / Clang static analysis</div>
      </div>
      <div className="hero-visual" aria-label="Compiler pipeline overview">
        <div className="visual-topline"><span>INTENTFORGE / ANALYSIS PIPELINE</span><span>READY</span></div>
        <div className="visual-code" aria-hidden="true">
          <div><span className="line-number">01</span><span className="code-keyword">int</span> <span className="code-function">main</span>() &#123;</div>
          <div><span className="line-number">02</span>  <span className="code-type">int</span> x = <span className="code-number">10</span>;</div>
          <div className="code-highlight"><span className="line-number">03</span>  <span className="code-keyword">if</span> (x &gt; <span className="code-number">5</span>) &#123;</div>
          <div><span className="line-number">04</span>    <span className="code-keyword">return</span> x;</div>
          <div><span className="line-number">05</span>  &#125;</div>
          <div><span className="line-number">06</span>  <span className="code-keyword">return</span> <span className="code-number">0</span>;</div>
          <div><span className="line-number">07</span>&#125;</div>
        </div>
        <div className="visual-connector"><span /><i /><span /></div>
        <div className="visual-results">
          <div className="visual-result"><span className="result-icon"><Code size={15} /></span><span><strong>Compiler evidence</strong><small>Syntax · types · source locations</small></span><span className="result-state">READY</span></div>
          <div className="visual-result"><span className="result-icon"><GitBranch size={15} /></span><span><strong>Repair candidates</strong><small>Requirements · examples · review</small></span><span className="result-state">REVIEW</span></div>
        </div>
        <div className="visual-caption"><span>ANALYSIS IS NOT APPROVAL</span><span>EVERY EDIT IS YOURS TO REVIEW</span></div>
      </div>
      <a className="hero-scroll" href="#features"><span /> Explore the workbench</a>
    </section>
  );
}

export function SiteSections() {
  return (
    <>
      <section className="site-section features-section" id="features">
        <div className="section-intro">
          <span className="section-kicker">A clearer way to reason about code</span>
          <h2>More than a diagnostic.<br /><span>A workspace for the whole review.</span></h2>
          <p>Move from a compiler finding to evidence-backed possibilities without handing control of your source to an automatic fixer.</p>
        </div>
        <div className="feature-grid">
          {features.map(({ icon: Icon, title, description }, index) => (
            <article className="feature-card" key={title}>
              <div className="feature-card-top"><span className="feature-icon"><Icon size={20} weight="regular" /></span><span>0{index + 1}</span></div>
              <h3>{title}</h3>
              <p>{description}</p>
              <a href="#workspace">Explore in the workbench <ArrowRight size={14} /></a>
            </article>
          ))}
        </div>
      </section>
      <section className="site-section process-section" id="how-it-works">
        <div className="process-heading">
          <div><span className="section-kicker">A transparent workflow</span><h2>From source to a<br />considered change.</h2></div>
          <p>Each stage leaves the evidence visible. No silent edits, no hidden assumptions.</p>
        </div>
        <div className="steps-grid">
          {steps.map((step) => (
            <article className="step-card" key={step.number}>
              <span className="step-number">{step.number}</span>
              <div className="step-rule" />
              <h3>{step.title}</h3>
              <p>{step.description}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="developer-section" id="developers">
        <div className="developer-copy">
          <span className="section-kicker">Built in the open</span>
          <h2>Made for people<br />who read the diff.</h2>
          <p>IntentForge is an open-source Mini-C compiler front end and code-repair workbench. Explore its implementation, supported language, and evaluation notes in the repository.</p>
          <a className="developer-link" href="https://github.com/now1die/IntentForge" target="_blank" rel="noreferrer">View IntentForge on GitHub <ArrowUpRight size={16} /></a>
        </div>
        <div className="developer-terminal" aria-label="Example development commands">
          <div className="terminal-bar"><span /><span /><span /><small>intentforge / local</small></div>
          <div className="terminal-content"><div><span className="terminal-prompt">$</span> python -m uvicorn backend.app.main:app</div><div className="terminal-muted">API ready · local development</div><div className="terminal-gap"><span className="terminal-prompt">$</span> npm --prefix frontend run dev</div><div className="terminal-success"><TerminalWindow size={15} /> Workbench ready at localhost:5173</div></div>
          <div className="terminal-foot"><span>PYTHON API</span><span>REACT + VITE</span><span>MINI-C / CLANG</span></div>
        </div>
      </section>
      <footer className="site-footer">
        <a className="site-logo" href="#top"><span className="site-logo-mark"><BracketsCurly size={18} weight="bold" /></span><span>IntentForge</span></a>
        <span>Compiler evidence. Human-reviewed repairs.</span>
        <a href="https://github.com/now1die/IntentForge" target="_blank" rel="noreferrer">Open source <ArrowUpRight size={14} /></a>
      </footer>
    </>
  );
}
