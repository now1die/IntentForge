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

export function WorkspaceHeader({ page, label, heading, description }: {
  page: Workspace;
  label: string;
  heading: string;
  description: string;
}) {
  const fade = useId();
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
        <path className="wave-marks" d="M16 22v10m-5-5h10m386 73v10m-5-5h10m-52-88v9m-4.5-4.5h9"/>
      </svg>
      {page === "examples" && <div className="workspace-code"><strong>Mini-C</strong><code><span>int</span> main() {"{"}<br/>&nbsp; <span>return</span> 0;<br/>{"}"}</code></div>}
    </div>
  </header>;
}
