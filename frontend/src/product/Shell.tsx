import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowClockwise, ArrowUpRight, BracketsCurly, GearSix, GithubLogo, List, X } from "@phosphor-icons/react";
import { Link, type Destination } from "./routes";
import { StartupDeparture } from "../components/StartupBoundary";
import { watchFrame } from "./motion";

const destinations = {
  compiler: { label: "Compiler", heading: "Compiler", description: "Check Mini-C source and inspect the evidence behind every diagnostic." },
  intention: { label: "Intention", heading: "Intention Analysis", description: "Compare what your code does with the behavior you expect." },
  research: { label: "Research Lab", heading: "Research Lab", description: "Inspect program structure, repair evidence, and reproducible benchmarks." },
  examples: { label: "Learn", heading: "Examples & Learning", description: "Explore realistic Mini-C examples and the evidence behind their results." },
};
const navItems = ["compiler", "intention", "research", "examples"] as const;
export const repository = "https://github.com/now1die/IntentForge";

export function ProductShell({ page, connection, execution, refresh, children }: {
  page: Destination;
  connection: string;
  execution: string;
  refresh: () => void;
  children: ReactNode;
}) {
  const [dialog, setDialog] = useState(false);
  const [menu, setMenu] = useState(false);
  const header = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  useEffect(() => watchFrame(window, "scroll", () => {
    header.current?.style.setProperty("--nav-progress", String(Math.min(1, Math.max(0, scrollY / 120))));
  }), []);
  useEffect(() => {
    setMenu(false);
    document.title = page in destinations
      ? `${destinations[page as keyof typeof destinations].heading} · IntentForge`
      : "IntentForge · Understand what code means";
  }, [page]);
  const workspace = page in destinations ? destinations[page as keyof typeof destinations] : null;
  return <div className="product" data-page={page}>
    <StartupDeparture/>
    <a className="product-skip" href="#workspace-main">Skip to content</a>
    <div className="nav-space">
      <header className="product-header" ref={header} onKeyDown={event => {
        if (event.key === "Escape" && menu) { setMenu(false); menuButton.current?.focus(); }
      }}>
        <Link to="home" className="product-wordmark" aria-label="IntentForge home"><BracketsCurly size={23} weight="bold" />IntentForge</Link>
        <button type="button" ref={menuButton} className="mobile-nav-toggle" aria-label={menu ? "Close navigation" : "Open navigation"}
          aria-controls="primary-nav" aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? <X size={21} /> : <List size={21} />}</button>
        <nav id="primary-nav" className="product-top-nav" data-open={menu} aria-label="Primary navigation">
          {navItems.map(item => <Link key={item} to={item} aria-current={page === item ? "page" : undefined}
            onClick={() => setMenu(false)}>{destinations[item].label}</Link>)}
        </nav>
        <div className="product-services">
          <a href={repository} aria-label="IntentForge on GitHub" title="GitHub"><GithubLogo size={21} /></a>
          {workspace ? <>
            <span className="product-connectivity" title={execution}><i className={connection === "Backend connected" ? "online" : ""} />{connection}</span>
            <button type="button" aria-label="Settings" title="Settings" onClick={() => setDialog(true)}><GearSix size={20} /></button>
          </> : <Link to="compiler" className="launch-link">Launch Workbench <ArrowUpRight size={16} /></Link>}
        </div>
      </header>
    </div>
    <main id="workspace-main" className={workspace ? "product-main" : "landing-main"} tabIndex={-1}>
      {workspace && <div className="product-intro" key={page}>
        <h1>{workspace.heading}</h1><p>{workspace.description}</p>
      </div>}
      {children}
    </main>
    {dialog && <dialog className="product-dialog" ref={node => { if (node && !node.open) node.showModal(); }}
      onClose={() => setDialog(false)} aria-labelledby="shell-dialog-title">
      <h2 id="shell-dialog-title">Workspace settings</h2><p>{connection}</p><p>{execution}</p>
      <button type="button" onClick={refresh}><ArrowClockwise size={15} /> Refresh connections</button>
      <form method="dialog"><button type="submit">Close</button></form>
    </dialog>}
  </div>;
}
