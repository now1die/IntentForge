import { Component, useEffect, useState, type ErrorInfo, type ReactNode, type CSSProperties } from "react";

import "../product/startup.css";

const brace = [[43,10],[35,13],[31,19],[31,28],[28,34],[22,38],[28,42],[31,48],[31,57],[35,64],[43,67]];
let startupWasVisible = false;
export function StartupExperience({ leaving = false }: {leaving?:boolean}) {
  useEffect(()=>{if(!leaving) startupWasVisible = true;},[leaving]);
  return <section className={`startup-experience ${leaving?"startup-exit":""}`}
    role={leaving?undefined:"status"} aria-hidden={leaving || undefined} aria-label={leaving ? undefined : "Loading IntentForge"}>
    <svg viewBox="0 0 100 77" aria-hidden="true">{[...brace,...brace.map(([x,y])=>[100-x,y])].map(([x,y],i)=>
      <circle key={i} cx={x} cy={y} r="2.5" style={{"--i":i,"--x":`${Math.sin(i*1.82)*55}px`,"--y":`${Math.cos(i*2.49)*46}px`} as CSSProperties}/>)}</svg>
    <span className="startup-brand">IntentForge</span>{!leaving && <span className="startup-status">Loading workbench components…</span>}
  </section>;
}

export function StartupDeparture() {
  const [active,setActive]=useState(()=>startupWasVisible && !matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(()=>{
    startupWasVisible=false;
    if(!active) return;
    const timer=window.setTimeout(()=>setActive(false),250);
    return ()=>clearTimeout(timer);
  },[active]);
  return active ? <StartupExperience leaving/> : null;
}

export function StartupMessage({ failed = false }: { failed?: boolean }) {
  if (!failed && !/^\/classic\/?$/.test(location.pathname)) return <StartupExperience/>;
  return (
    <main className="startup-message" role={failed ? "alert" : "status"}>
      <h1>{failed ? "Workbench could not load" : "Loading Compiler Workbench…"}</h1>
      {failed ? (
        <>
          <p>Reload the page. If the problem continues, check the browser Console and Network panels.</p>
          <button className="primary" onClick={() => window.location.reload()}>Reload workbench</button>
        </>
      ) : null}
    </main>
  );
}

export class StartupBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) console.error("Workbench startup failed", error, info.componentStack);
  }

  render() {
    return this.state.failed ? <StartupMessage failed /> : this.props.children;
  }
}
