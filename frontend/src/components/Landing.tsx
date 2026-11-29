import {
  ArrowRight,
  ArrowUpRight,
  BracketsCurly,
  GitBranch,
  GithubLogo,
  StackSimple,
  TreeStructure,
  TerminalWindow,
} from "@phosphor-icons/react";
import { GlyphField } from "./GlyphField";
import "./landing.css";
const repo = "https://github.com/now1die/IntentForge";
const docs =
  repo + "/blob/phase-1-intention-benchmarking/docs/phase13_demo_guide.md";
const capabilities = [
  {
    icon: BracketsCurly,
    title: "Compiler diagnostics",
    body: "Trace a lexical, syntax, or semantic issue back to its location in your source.",
  },
  {
    icon: TreeStructure,
    title: "Structural evidence",
    body: "Inspect the syntax tree, tokens, and symbol table behind a compiler result.",
  },
  {
    icon: GitBranch,
    title: "Reviewed repairs",
    body: "Compare proposed edits with the original source and review the evidence before applying a change.",
  },
];
function Brand() {
  return (
    <a className="if-brand" href="#top" aria-label="IntentForge home">
      <span className="if-mark" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      IntentForge
    </a>
  );
}
export default function Landing() {
  return (
    <div className="if-site" id="top">
      <a className="if-skip" href="#content">
        Skip to content
      </a>
      <header className="if-header">
        <Brand />
        <nav aria-label="Main navigation">
          <a href="#platform">Platform</a>
          <a href="#workflow">Workflow</a>
          <a href={docs}>
            Docs <ArrowUpRight />
          </a>
        </nav>
        <a className="if-repo" href={repo}>
          <GithubLogo weight="fill" /> GitHub <ArrowUpRight />
        </a>
      </header>
      <main id="content">
        <section className="if-hero">
          <div className="if-lead">
            <div className="if-label">
              <span className="if-led" /> COMPILER WORKBENCH
            </div>
            <h1>
              Code meets
              <br />
              <span>intent.</span>
            </h1>
            <p>
              A compiler workbench for understanding Mini-C, inspecting
              evidence, and reviewing code repairs.
            </p>
            <div className="if-actions">
              <a className="if-button" href="/workbench">
                Open workbench <ArrowRight />
              </a>
              <a className="if-textlink" href={docs}>
                Read the docs <ArrowUpRight />
              </a>
            </div>
          </div>
          <GlyphField />
        </section>
        <div className="if-strip" aria-label="Workbench capabilities">
          {[
            [TerminalWindow, "Mini-C", "LANGUAGE"],
            [StackSimple, "Static analysis", "COMPILER"],
            [TreeStructure, "AST inspection", "STRUCTURE"],
            [GitBranch, "Repair review", "INTENTION"],
          ].map(([Icon, title, label]) => {
            const Symbol = Icon as typeof GitBranch;
            return (
              <div key={String(title)}>
                <Symbol />
                <div>
                  <small>{String(label)}</small>
                  <strong>{String(title)}</strong>
                </div>
              </div>
            );
          })}
        </div>
        <section id="platform" className="if-section">
          <div className="if-label">
            <span className="if-dash" /> 01 / PLATFORM
          </div>
          <h2>Inside the workbench.</h2>
          <div className="if-cards">
            {capabilities.map(({ icon: Icon, title, body }, i) => (
              <article key={title}>
                <div>
                  <Icon />
                  <small>0{i + 1}</small>
                </div>
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </section>
        <section id="workflow" className="if-section if-flow">
          <div>
            <div className="if-label">
              <span className="if-dash" /> 02 / WORKFLOW
            </div>
            <h2>
              From source
              <br />
              to decision.
            </h2>
            <a className="if-textlink" href={docs}>
              Follow the walkthrough <ArrowUpRight />
            </a>
          </div>
          <ol>
            {[
              [
                "Analyze source",
                "Open a Mini-C example and run the compiler checks.",
              ],
              [
                "Inspect evidence",
                "Follow source locations and compare the compiler’s findings with your expectations.",
              ],
              [
                "Review the change",
                "Read the proposed diff and its limitations. Approve an intention repair only if it matches your goal.",
              ],
            ].map(([a, b], i) => (
              <li key={a}>
                <small>0{i + 1}</small>
                <div>
                  <h3>{a}</h3>
                  <p>{b}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </main>
      <footer>
        <Brand />
        <a href={repo}>
          Source on GitHub <ArrowUpRight />
        </a>
      </footer>
    </div>
  );
}
