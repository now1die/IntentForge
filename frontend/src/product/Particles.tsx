import { themeEvent } from "./theme";
import { useEffect, useRef, useState } from "react";
import { GitBranch, GitDiff, Target, TreeStructure } from "@phosphor-icons/react";
import { wavePoint } from "./wave";
import { useReducedMotion } from "./motion";

const modes = ["AST", "CFG", "Intention", "Repair"] as const;
const themeTones = {
  dark:[[237,242,255],[163,178,201],[130,170,255]],
  light:[[16,17,20],[66,73,86],[37,99,235]],
};
const paletteDuration=170;
type Mode = typeof modes[number];
type Point = readonly [number, number];
type Edge = readonly [number, number];
const shapes: Record<Mode, { nodes: Point[]; edges: Edge[] }> = {
  AST: { nodes: [[.5,.12],[.27,.34],[.73,.34],[.15,.59],[.38,.59],[.62,.59],[.85,.59],[.08,.83],[.23,.83],[.81,.83],[.93,.83]],
    edges:[[0,1],[0,2],[1,3],[1,4],[2,5],[2,6],[3,7],[3,8],[6,9],[6,10]] },
  CFG: { nodes:[[.5,.11],[.5,.31],[.19,.56],[.81,.56],[.5,.75],[.5,.91]],
    edges:[[0,1],[1,2],[1,3],[2,4],[3,4],[4,5],[3,1]] },
  Intention: { nodes:[[.45,.47],[.14,.27],[.17,.72],[.50,.14],[.79,.26],[.82,.69],[.49,.86],[.66,.42],[.34,.67]],
    edges:[[0,1],[0,2],[0,3],[0,5],[0,6],[1,8],[2,8],[3,7],[4,7],[5,7],[6,8],[7,8]] },
  Repair: { nodes:[[.18,.22],[.42,.22],[.18,.43],[.37,.43],[.18,.64],[.42,.64],[.58,.34],[.85,.34],[.58,.55],[.81,.55],[.58,.76],[.85,.76]],
    edges:[[0,1],[2,3],[4,5],[6,7],[8,9],[10,11],[3,8]] },
};
const explanations: Record<Mode,string> = {
  AST: "Abstract syntax tree · the hierarchy of the source",
  CFG: "Control-flow graph · the paths a program can take",
  Intention: "Intention · relationships between requirements and evidence",
  Repair: "Repair · the current code alongside a proposed change",
};

const callouts = [
  { mode: "AST", Icon: TreeStructure, line: "M151 71h50l60 56", x: 261, y: 127 },
  { mode: "CFG", Icon: GitBranch, line: "M120 265h53l82-69", x: 255, y: 196 },
  { mode: "Intention", Icon: Target, line: "M579 65h-43l-65 67", x: 471, y: 132 },
  { mode: "Repair", Icon: GitDiff, line: "M562 266h-40l-44-48", x: 478, y: 218 },
] as const;

function rand(i: number) {
  const value = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function shapePoint(mode: Mode, index: number): Point {
  const {nodes, edges} = shapes[mode];
  const angle = rand(index+50) * Math.PI*2;
  const scatter = rand(index+90);
  if (index % 5 < 3) {
    const center = nodes[Math.floor(rand(index+17) * nodes.length)];
    const radius = .006 + scatter * .024;
    return [center[0] + Math.cos(angle)*radius, center[1] + Math.sin(angle)*radius];
  }
  const [start,end] = edges[Math.floor(rand(index+23) * edges.length)];
  const fraction = rand(index+1);
  return [nodes[start][0] + (nodes[end][0] - nodes[start][0])*fraction + (scatter-.5)*.004,
    nodes[start][1] + (nodes[end][1] - nodes[start][1])*fraction + Math.sin(angle)*.004];
}

export default function Particles() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode | null>(null);
  const [selected, setSelected] = useState<Mode | null>(null);
  const reduced = useReducedMotion();
  const modeRef = useRef<Mode | null>(null);
  const wake = useRef<() => void>(() => undefined);
  const active = mode ?? selected;
  useEffect(() => { modeRef.current = active; wake.current(); }, [active]);
  useEffect(() => {
    const element = canvas.current;
    const area = field.current;
    const ctx = element?.getContext("2d", {alpha:true});
    if (!element || !area || !ctx) return;
    let w = 1, h = 1, ratio = 1, frame = 0, visible = false, ticks = 0;
    let lastFrame = 0, slowFrames = 0, densityStep = 1;
    let calm = 0, scroll = 0, startY = area.getBoundingClientRect().top + scrollY;
    const pointer = {x:0,y:0,velocity:0,visible:false};
    const ripple = {x:0,y:0,since:-10000};
    const tones = () => themeTones[document.documentElement.dataset.theme==="dark" ? "dark" : "light"];
    let origin=tones(),targetTones=origin,changedAt=-Infinity;
    function paletteAt(time:number) {
      const blend=reduced ? 1 : Math.min(1,Math.max(0,(time-changedAt)/paletteDuration));
      return {blend,colors:blend===1 ? targetTones : origin.map((channels,index)=>
        channels.map((value,channel)=>Math.round(value+(targetTones[index][channel]-value)*blend)))};
    }
    let palette=origin.map(rgb=>`rgb(${rgb.join(" ")})`);
    element.dataset.paletteBlend="1.00";
    const columns = (navigator.hardwareConcurrency ?? 4) < 4 ? 76 : 126;
    const points = Array.from({length:columns * 52}, (_, i) => {
      const u = ((i % columns) + rand(i*3)*.29) / columns;
      const depth = i < columns*44 ? ((Math.floor(i / columns) % 22) + rand(i*3+1)*.23) / 22
        : .54 + ((Math.floor(i / columns) % 8) + rand(i*3+1)*.24) * .03;
      const layer = i < columns*22 ? -.70 : i < columns*44 ? .61 : .12;
      const noise = rand(i*3+2);
      return {
        u, depth, x:0, y:0, dx:0, dy:0,
        home:wavePoint(u, depth, layer, .36),
        morph:Object.fromEntries(modes.map(item => [item,shapePoint(item,i)])) as Record<Mode,Point>,
        driftX:Math.cos(u*10.4 + depth*2.45) * .036,
        driftY:Math.sin(u*10.4 + depth*2.45) * .036,
        waveInk:u > .62 && u < .84 && noise > .79 ? 2 : layer < 0 ? 1 : 0,
        morphInk:noise > .73 ? 2 : layer < 0 ? 1 : 0,
        halfShadow:Math.min(1, .22 + Math.sin(Math.PI * u) * 2.4),
        opacity:layer < 0 ? .23 + depth*.41 : .43 + depth*.54,
        size:.7 + depth * 1.17 + noise * .24,
      };
    });
    const started = performance.now();
    const draw = (time: number, reset = false) => {
      const interval = lastFrame === 0 ? 16.67 : Math.max(4,Math.min(50,time-lastFrame));
      lastFrame = time;
      ticks++;
      if (changedAt!==-Infinity) {
        const {blend,colors}=paletteAt(time);
        palette=colors.map(rgb=>`rgb(${rgb.join(" ")})`);
        element.dataset.paletteBlend=blend.toFixed(2);
        if (blend===1) changedAt=-Infinity;
      }
      ctx.clearRect(0,0,w,h);
      const targetMode = modeRef.current;
      calm = reduced ? 0 : Math.min(1, Math.max(0, (scroll - startY + h*.24)/(h*.93)));
      const phase = (time - started) * .00115;
      const crest = reduced ? 0 : Math.sin(phase);
      const trough = reduced ? 0 : (Math.cos(phase) - 1) * .5;
      const fade = 1 - calm * .55;
      const stride = w < 420 ? 2 : densityStep;
      const scale = interval / 16.67;
      const recovery = 1 - .85 ** scale;
      const ease = reset || reduced ? 1 : 1 - (targetMode ? .87 : .93) ** scale;
      const renderStart = performance.now();
      const age = time - ripple.since;
      let energy = 0, morphError = 0;
      for (let i=0; i<points.length; i+=stride) {
        const p = points[i];
        const target = targetMode ? p.morph[targetMode] : null;
        const perspective = reduced || target ? 0 : (p.depth - .5) * (.055 + pointer.x / w * .025);
        const bx = w * (target ? .12 + target[0] * .76 : p.home[0] + (p.u - .5) * perspective);
        const by = h * (target ? .08 + target[1] * .84 : p.home[1] + p.driftX*crest + p.driftY*trough);
        const ex = bx + (p.u-.5)*w*calm*.32;
        const ey = by + (p.depth-.45)*h*calm*.42;
        let fx=0, fy=0;
        if (!reduced && pointer.visible) {
          const offsetX = ex-pointer.x, offsetY = ey-pointer.y;
          const distanceSquared = offsetX*offsetX + offsetY*offsetY;
          if (distanceSquared < 98*98 && distanceSquared > 1) {
            const distance = Math.sqrt(distanceSquared);
            const force = (1-distance/98)**2 * (27 + pointer.velocity*.75) / distance;
            fx += offsetX*force;
            fy += offsetY*force;
          }
        }
        if (!reduced && age < 660) {
          const rx=ex-ripple.x, ry=ey-ripple.y;
          const rd=Math.hypot(rx,ry);
          const force=Math.max(0,1-Math.abs(rd-age*.30)/52)*(1-age/660)*19;
          if (rd > 1) { fx += rx/rd*force; fy+=ry/rd*force; }
        }
        p.dx += (fx-p.dx)*recovery; p.dy += (fy-p.dy)*recovery;
        energy += Math.abs(p.dx)+Math.abs(p.dy);
        p.x += (ex+p.dx-p.x)*ease; p.y += (ey+p.dy-p.y)*ease;
        if (target) morphError += Math.abs(ex+p.dx-p.x) + Math.abs(ey+p.dy-p.y);
        ctx.fillStyle = palette[target ? p.morphInk : p.waveInk];
        ctx.globalAlpha = p.opacity * (target ? 1 : p.halfShadow) * fade;
        ctx.fillRect(p.x,p.y,p.size,p.size);
      }
      ctx.globalAlpha=1;
      const renderMs = performance.now() - renderStart;
      if (!targetMode && !pointer.visible && !reduced && ticks>12) {
        slowFrames = renderMs>13 || interval>28 ? slowFrames+1 : Math.max(0,slowFrames-1);
        if (slowFrames>18) densityStep=2;
      }
      element.dataset.renderMs=renderMs.toFixed(2);
      element.dataset.particles=String(Math.ceil(points.length/stride));
      element.dataset.frame=String(ticks);
      element.dataset.shape=targetMode ?? "wave";
      element.dataset.morphError=targetMode ? (morphError/(points.length/stride)).toFixed(2) : "";
      element.dataset.dispersion=calm.toFixed(2);
      element.dataset.ripple=String(age<660);
      element.dataset.deflection=(energy/(points.length/stride)).toFixed(3);
    };
    const stop = () => { cancelAnimationFrame(frame); frame=0; lastFrame=0; element.dataset.running="false"; };
    const animate = (time:number) => {
      frame=0;
      if (!visible || document.hidden || reduced) return;
      draw(time);
      frame=requestAnimationFrame(animate);
    };
    const sync = () => {
      if (!visible || document.hidden) { stop(); return; }
      if (reduced) { stop(); draw(0,true); }
      else if (!frame) { element.dataset.running="true"; frame=requestAnimationFrame(animate); }
    };
    wake.current=sync;
    const resize = new ResizeObserver(() => {
      w=Math.max(1,area.clientWidth); h=Math.max(1,area.clientHeight);
      startY=area.getBoundingClientRect().top+scrollY;
      ratio=Math.min(1.6,devicePixelRatio || 1);
      element.width=Math.round(w*ratio); element.height=Math.round(h*ratio);
      ctx.setTransform(ratio,0,0,ratio,0,0);
      if (!document.hidden) draw(performance.now(),true);
      sync();
    });
    resize.observe(area);
    const intersection = new IntersectionObserver(([entry]) => { visible=entry.isIntersecting; sync(); });
    intersection.observe(area);
    const onScroll=()=> { scroll=scrollY; };
    const move=(event:PointerEvent) => {
      const box=area.getBoundingClientRect();
      const x=event.clientX-box.left,y=event.clientY-box.top;
      const speed=pointer.visible ? Math.hypot(pointer.x-x,pointer.y-y) : 0;
      if (speed>36 && performance.now()-ripple.since>160) Object.assign(ripple,{x,y,since:performance.now()});
      Object.assign(pointer,{x,y,visible:true,velocity:Math.min(65,speed)});
    };
    const leave=()=> { pointer.visible=false; pointer.velocity=0; };
    const pulse=(event:PointerEvent) => {
      const box=area.getBoundingClientRect();
      Object.assign(ripple,{x:event.clientX-box.left,y:event.clientY-box.top,since:performance.now()});
    };
    onScroll();
    const recolor=()=>{
      const time=performance.now();
      origin=paletteAt(time).colors;
      targetTones=tones();
      changedAt=time;
      sync();
    };
    document.addEventListener(themeEvent,recolor);
    document.addEventListener("visibilitychange",sync);
    window.addEventListener("scroll",onScroll,{passive:true});
    area.addEventListener("pointermove",move,{passive:true});
    area.addEventListener("pointerleave",leave);
    area.addEventListener("pointerdown",pulse,{passive:true});
    return () => {
      stop(); resize.disconnect(); intersection.disconnect();
      document.removeEventListener(themeEvent,recolor);
      document.removeEventListener("visibilitychange",sync);
      window.removeEventListener("scroll",onScroll);
      area.removeEventListener("pointermove",move);
      area.removeEventListener("pointerleave",leave);
      area.removeEventListener("pointerdown",pulse);
      wake.current=()=>undefined;
    };
  }, [reduced]);

  return <figure className="particle-figure" aria-label="Illustrative particle sculpture">
    <div className="particle-field" ref={field}>
      <canvas ref={canvas} aria-hidden="true" />
    </div>
    <figcaption>
      <svg className="particle-leaders" viewBox="0 0 680 340" preserveAspectRatio="none" aria-hidden="true">
        {callouts.map(({ mode: item, line, x, y }) => <g key={item} data-active={active===item}>
          <path d={line}/><circle cx={x} cy={y} r="3"/>
        </g>)}
      </svg>
      <div className="particle-controls" aria-label="Particle structures" role="group">{callouts.map(({ mode: item, Icon }) => <button type="button" key={item}
        data-structure={item} aria-pressed={active===item} onMouseEnter={()=>setMode(item)} onMouseLeave={()=>setMode(null)}
        onFocus={()=>setMode(item)} onBlur={()=>setMode(null)}
        onClick={()=>setSelected(previous=>previous===item?null:item)}
        onKeyDown={event=>{if(event.key==="Escape"){setMode(null);setSelected(null);}}}><Icon size={15}/>{item}</button>)}</div>
      <span className="particle-caption">{active ? explanations[active] : "Illustrative program structures"}</span>
    </figcaption>
  </figure>;
}
