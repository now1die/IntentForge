import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowClockwise, ArrowUpRight, BookOpen, BracketsCurly, Code, Flask, GearSix, GithubLogo, List, Target, X } from "@phosphor-icons/react";
import { Link, takePreviewOrigin, type Destination } from "./routes";
import { StartupDeparture } from "../components/StartupBoundary";
import { Commands } from "./Commands";
import { WorkspaceHeader } from "./WorkspaceHeader";
import { useAppearance, type Theme } from "./theme";
import { motionQuery, watchFrame } from "./motion";

const destinations = {
  compiler: { Icon: Code, section: "Compiler", label: "Compiler", heading: "Compiler", description: "Check Mini-C source and inspect the evidence behind every diagnostic." },
  intention: { Icon: Target, section: "Intention analysis", label: "Intention", heading: "Intention Analysis", description: "Compare what your code does with the behavior you expect." },
  research: { Icon: Flask, section: "Research & analysis", label: "Research Lab", heading: "Research Lab", description: "Inspect program structure, repair evidence, and reproducible benchmarks." },
  examples: { Icon: BookOpen, section: "Examples & learning", label: "Learn", heading: "Practice, explore and learn.", description: "Explore realistic Mini-C examples and the evidence behind their results." },
};
const navItems = ["compiler", "intention", "research", "examples"] as const;
export const repository = "https://github.com/now1die/IntentForge";

export function ProductShell({ page, connection, execution, refresh, commands, settings, children }: {
  page: Destination;
  connection: string;
  execution: string;
  refresh: () => void;
  commands: {label:string; run:()=>void; available?:boolean|(()=>boolean)}[];
  settings?: ReactNode;
  children: ReactNode;
}) {
  const [theme,chooseTheme]=useAppearance();
  const [dialog, setDialog] = useState(false);
  const [menu, setMenu] = useState(false);
  const header = useRef<HTMLElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLElement>(null);
  const previousPage = useRef(page);
  useLayoutEffect(() => {
    if (previousPage.current === page) return;
    previousPage.current = page;
    const destination=main.current;
    destination?.focus({preventScroll:true});
    const origin=takePreviewOrigin(page);
    if (!origin || document.hidden || matchMedia(motionQuery).matches) return;
    const caption=destination?.querySelector<HTMLElement>(".workspace-key");
    if (!caption?.animate) return;
    const target=caption.getBoundingClientRect();
    const offset=(pixels:number)=>Math.max(-24,Math.min(24,pixels));
    const tokens=getComputedStyle(caption);
    const duration=Number.parseFloat(tokens.getPropertyValue("--motion-route"));
    const animation=caption.animate([
      {transform:`translate(${offset(origin.x-target.left)}px,${offset(origin.y-target.top)}px)`},
      {transform:"translate(0,0)"},
    ],{duration,easing:tokens.getPropertyValue("--ease-out").trim()});
    const media=matchMedia(motionQuery);
    const cancel=()=>{if (media.matches || document.hidden) animation.cancel();};
    media.addEventListener("change",cancel);
    document.addEventListener("visibilitychange",cancel);
    return ()=>{
      media.removeEventListener("change",cancel);
      document.removeEventListener("visibilitychange",cancel);
      animation.cancel();
    };
  }, [page]);
  useEffect(() => watchFrame(window, "scroll", () => {
    header.current?.style.setProperty("--nav-progress", String(Math.min(1, Math.max(0, scrollY / 120))));
  }), []);
  useEffect(() => {
    setMenu(false);
    document.title = page in destinations
      ? `${destinations[page as keyof typeof destinations].heading} · IntentForge`
      : "IntentForge · Understand what code means";
  }, [page]);
  useLayoutEffect(() => {
    const nav = navigation.current;
    if (!nav) return;
    function indicator() {
      if (!nav) return;
      const link = nav.querySelector<HTMLElement>('[aria-current="page"]');
      nav.style.setProperty("--active-width", `${link?.offsetWidth ?? 0}px`);
      if (link) nav.style.setProperty("--active-left", `${link.offsetLeft}px`);
    }
    const observer = new ResizeObserver(indicator);
    observer.observe(nav);
    indicator();
    return () => observer.disconnect();
  }, [page]);
  const workspacePage = page === "home" || page === "missing" ? null : page;
  const workspace = workspacePage && destinations[workspacePage];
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
        <nav ref={navigation} id="primary-nav" className="product-top-nav" data-open={menu} aria-label="Primary navigation">
          {navItems.map(item => {
            const { Icon, label } = destinations[item];
            return <Link key={item} to={item} aria-current={page === item ? "page" : undefined}
              onClick={() => setMenu(false)}><Icon size={17} aria-hidden="true"/>{label}</Link>;
          })}
        </nav>
        <div className="product-services">
          <Commands page={page} actions={commands}/>
          <a href={repository} aria-label="IntentForge on GitHub" title="GitHub"><GithubLogo size={21} /></a>
          {workspace ? <>
            <span className="product-connectivity" title={execution}><i className={connection === "Backend connected" ? "online" : ""} />{connection}</span>
            <button type="button" aria-label="Settings" title="Settings" onClick={() => setDialog(true)}><GearSix size={20} /></button>
          </> : <Link to="compiler" className="launch-link">Launch Workbench <ArrowUpRight size={16} /></Link>}
        </div>
      </header>
    </div>
    <main ref={main} id="workspace-main" data-destination={page} className={workspace ? "product-main" : "landing-main"} tabIndex={-1}>
      {workspacePage && workspace && <WorkspaceHeader key={page} page={workspacePage} label={workspace.section}
        heading={workspace.heading} description={workspace.description}/>}
      {children}
    </main>
    {dialog && <dialog className="product-dialog" ref={node => { if (node && !node.open) node.showModal(); }}
      onClose={() => setDialog(false)} aria-labelledby="shell-dialog-title">
      <h2 id="shell-dialog-title">Workspace settings</h2><p>{connection}</p><p>{execution}</p>
      <label className="appearance-field">Appearance<select aria-label="Appearance" value={theme} onChange={event=>chooseTheme(event.target.value as Theme)}>
        <option value="light">Light</option><option value="dark">Dark</option><option value="system">System</option>
      </select></label>{settings}
      <button type="button" onClick={refresh}><ArrowClockwise size={15} /> Refresh connections</button>
      <form method="dialog"><button type="submit">Close</button></form>
    </dialog>}
  </div>;
}
