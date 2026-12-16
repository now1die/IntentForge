import type { ExperimentProfile } from "../types/intelligence";
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowsOut, Copy, X } from "@phosphor-icons/react";

export function CopyControl({ text, label }: { text: string; label: string }) {
  const [message, setMessage] = useState("");
  async function copy() {
    setMessage("");
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Copied");
    } catch {
      setMessage("Clipboard unavailable");
    }
  }
  return <span className="copy-control">
    <button type="button" aria-label={label} title={label} onClick={() => void copy()}><Copy size={16} aria-hidden="true"/></button>
    {message && <span role="status" className="copy-feedback">{message}</span>}
  </span>;
}

// Keep the same subtree mounted when promoting a workspace into the top layer.
export function FocusRegion({ label, children }: {
  label: string; children: (action: ReactNode) => ReactNode;
}) {
  const region = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const exit = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const heading = useId();
  const [active, setActive] = useState(false);
  useLayoutEffect(()=>{
    if (active) exit.current?.focus();
    else if (restoreFocus.current) {
      restoreFocus.current = false;
      trigger.current?.focus();
    }
  },[active]);
  function open() {
    const dialog = region.current;
    if (!dialog || dialog.matches(":modal")) return;
    dialog.removeAttribute("open");
    dialog.showModal();
    setActive(true);
  }
  function restore() {
    const dialog = region.current;
    if (!dialog || dialog.matches(":modal")) return;
    dialog.setAttribute("open", "");
    restoreFocus.current = true;
    setActive(false);
  }
  return <dialog ref={region} open className="focus-region" role={active ? "dialog" : "presentation"}
    aria-labelledby={active ? heading : undefined} onClose={restore}>
    {active && <div className="focus-heading"><h2 id={heading}>{label}</h2>
      <button type="button" ref={exit} onClick={() => region.current?.close()}><X size={17}/> Exit focus mode</button>
    </div>}
    {children(<button ref={trigger} type="button" aria-label={`Focus ${label.toLowerCase()}`}
      title={`Focus ${label.toLowerCase()}`} onClick={open} hidden={active}><ArrowsOut size={16}/></button>)}
  </dialog>;
}

type LayoutName = "compiler" | "intention" | "research-source" | "research-evidence";
const layoutDefaults: Record<LayoutName, [number, number, number]> = {
  compiler: [57, 42, 67], intention: [49, 39, 61], "research-source": [24, 19, 30], "research-evidence": [24, 19, 30],
};

export function useWorkspaceSize(name: LayoutName) {
  const [initial, min, max] = layoutDefaults[name];
  const key = `intentforge.layout.${name}`;
  const [size, setSize] = useState(() => {
    try {
      const stored = Number(localStorage.getItem(key));
      if (stored >= min && stored <= max) return stored;
    } catch { /* Layout preferences are optional. */ }
    return initial;
  });
  const latest = useRef(size);
  function update(value: number) {
    latest.current = Math.min(max, Math.max(min, Math.round(value)));
    setSize(latest.current);
  }
  function save() {
    try { localStorage.setItem(key, String(latest.current)); } catch { /* Layout preferences are optional. */ }
  }
  return { size, min, max, initial, update, save };
}

export type WorkspaceSize = ReturnType<typeof useWorkspaceSize>;

export function Splitter({ label, layout, align = "end" }: { label: string; layout: WorkspaceSize; align?: "start" | "end" }) {
  const { size, min, max, initial, update, save } = layout;
  const start = useRef<{ x: number; size: number; width: number } | null>(null);
  const direction = align === "start" ? -1 : 1;
  function keydown(event: KeyboardEvent) {
    const next = { ArrowLeft: size - 2 * direction, ArrowRight: size + 2 * direction, Home: min, End: max }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    update(next);
  }
  return <div className="workspace-splitter" data-align={align} role="separator" tabIndex={0}
    aria-label={label} aria-orientation="vertical" aria-valuenow={size} aria-valuemin={min} aria-valuemax={max} aria-valuetext={`${size}%`}
    title="Drag or use the arrow keys to resize. Double-click to reset."
    onKeyDown={keydown} onKeyUp={save} onBlur={save} onDoubleClick={() => update(initial)}
    onPointerDown={event => {
      if (event.button !== 0) return;
      const width = event.currentTarget.closest(".product-workspace")?.clientWidth;
      if (!width) return;
      start.current = { x: event.clientX, size, width };
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.focus({ preventScroll: true });
    }}
    onPointerMove={event => {
      const origin = start.current;
      if (origin) update(origin.size + direction * (event.clientX - origin.x) * 100 / origin.width);
    }}
    onLostPointerCapture={() => { start.current = null; save(); }}/>;
}


export function ExperimentProfileSelect({value,onChange}:{
  value:ExperimentProfile; onChange:(value:ExperimentProfile)=>void;
}) {
  return <label>Experimental profile <select aria-label="Experimental profile" value={value} onChange={event=>onChange(event.target.value as ExperimentProfile)}>
    <option value="phase15-contractual-v3">Contractual v3</option>
    <option value="phase15-bounded-v4">Bounded v4</option>
  </select></label>;
}
