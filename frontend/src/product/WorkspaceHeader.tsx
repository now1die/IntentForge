import { useId } from "react";
import { wavePoint } from "./wave";

type Workspace = "compiler" | "intention" | "research" | "examples";

const phases: Record<Workspace,number> = { compiler: .3, intention: 1.1, research: 2.1, examples: 3 };

const artwork = new Map<Workspace,string[]>();

function artworkFor(page: Workspace) {
  const cached = artwork.get(page);
  if (cached) return cached;
  const phase = phases[page];
  const strokes = ["", "", ""];
  for (let row = 0; row < 24; row++) {
    for (let column = 0; column < 65; column++) {
      const u = column / 64;
      const [x, y] = wavePoint(u, (row % 12) / 11, row < 12 ? .7 : -.7, phase);
      const highlight = page !== "compiler" && column > 40 && column < 51 && row % 3 === 0;
      const weight = highlight ? 2 : row < 12 ? 0 : 1;
      strokes[weight] += `M${(x*440).toFixed(1)} ${(y*138).toFixed(1)}h.15`;
    }
  }
  artwork.set(page, strokes);
  return strokes;
}

const motifs = {
  compiler: {
    route:"M161 72h38m40 0h24m35 0h29m-143-2v29h38",
    anchors:[[143,72],[219,72],[283,72],[346,72]] as const,
    labels:["int","name","(",")"],
  },
  intention: {
    route:"M148 44h41l44 27-44 27h-41m85-27 50-27h39m-89 27 50 27h39",
    anchors:[[129,44],[129,98],[234,71],[341,44],[341,98]] as const,
    labels:["input","actual","compare","rule","expected"],
  },
  research: {
    route:"M145 67h61m25-15V39h42m-42 43v19h42m30-62h32v62h-32m32-30h27",
    anchors:[[127,67],[231,67],[289,39],[289,101],[379,71]] as const,
    labels:["entry","if","true","false","exit"],
  },
};
export function WorkspaceHeader({ page, label, heading, description }: {
  page: Workspace;
  label: string;
  heading: string;
  description: string;
}) {
  const fade = useId();
  const motif = page === "examples" ? null : motifs[page];
  return <header className="product-intro" data-art={page}>
    <div className="workspace-intro-copy">
      <p className="workspace-key">{label}</p><h1>{heading}</h1><p>{description}</p>
    </div>
    <div className="workspace-art" aria-hidden="true">
      <svg viewBox="0 0 440 138" preserveAspectRatio="xMidYMid meet">
        <defs><linearGradient id={fade}><stop stopColor="black"/><stop offset=".14" stopColor="white"/>
          <stop offset=".87" stopColor="white"/><stop offset="1" stopColor="black"/></linearGradient>
          <mask id={fade+"-dots"}><rect width="440" height="138" fill={`url(#${fade})`}/></mask></defs>
        <g mask={`url(#${fade}-dots)`}>
          {artworkFor(page).map((path,index)=><path key={index} className={`wave-ink wave-ink-${index}`} d={path}/>)}
        </g>
        {motif && <g className="workspace-motif">
          <path d={motif.route}/>{motif.anchors.map(([x,y],index)=><g key={index} className={index===2?"active-anchor":undefined}>
            <rect x={x-18} y={y-8} width="36" height="16" rx="4"/><text x={x} y={y+2.5}>{motif.labels[index]}</text>
          </g>)}
        </g>}
        <path className="wave-marks" d="M16 22v10m-5-5h10m386 73v10m-5-5h10m-52-88v9m-4.5-4.5h9"/>
      </svg>
      {page === "examples" && <div className="workspace-code"><strong>Mini-C</strong><code><span>int</span> main() {"{"}<br/>&nbsp; <span>return</span> 0;<br/>{"}"}</code></div>}
    </div>
  </header>;
}
