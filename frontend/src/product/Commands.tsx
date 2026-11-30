import { useEffect, useRef, useState } from "react";
import { MagnifyingGlass } from "@phosphor-icons/react";
import { goTo, paths, type Destination } from "./routes";

type Command = { label: string; run: () => void; available?: boolean | (()=>boolean) };
const destinations = [
  ["Go to Homepage", "home"], ["Open Compiler", "compiler"], ["Open Intention", "intention"],
  ["Open Research Lab", "research"], ["Open Learn", "examples"],
] as const;

export function Commands({ page, actions }: { page: Destination; actions: Command[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  const pending = useRef<(() => void) | null>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const [help, setHelp] = useState(false);
  const [isOpen,setOpen] = useState(false);
  const open = () => {
    if (document.querySelector("dialog:modal")) return;
    origin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setQuery("");
    setSelected(0);
    setHelp(false);
    setOpen(true);
    dialog.current?.showModal();
    input.current?.focus();
  };
  useEffect(() => {
    const trigger = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.shiftKey || event.repeat ||
          event.isComposing || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k") return;
      if (document.querySelector("dialog:modal")) return;
      event.preventDefault();
      event.stopPropagation();
      open();
    };
    window.addEventListener("keydown", trigger, true);
    return () => window.removeEventListener("keydown", trigger, true);
  }, []);
  const helpCommand = "Keyboard shortcut help";
  const commands: Command[] = [
    ...destinations.filter(([,to]) => to !== page).map(([label,to]) => ({ label, run: () => goTo(to) })),
    ...actions.filter(action => typeof action.available === "function" ? isOpen && action.available() : action.available !== false),
    { label: "Search examples", run: () => {
      if (page === "examples") document.querySelector<HTMLInputElement>(".example-filters input")?.focus();
      else {
        goTo("examples");
        const focusSearch = () => {
          const search = document.querySelector<HTMLInputElement>(".example-filters input");
          search?.focus();
          return !!search;
        };
        if (focusSearch()) return;
        const observer = new MutationObserver(() => { if (focusSearch() || location.pathname !== paths.examples) observer.disconnect(); });
        observer.observe(document.querySelector("#workspace-main")!, {childList:true, subtree:true});
        window.setTimeout(() => observer.disconnect(), 3000);
      }
    } },
    { label: helpCommand, run: () => setHelp(true) },
  ];
  const matches = commands.filter(command => command.label.toLowerCase().includes(query.trim().toLowerCase()));
  const active = Math.min(selected, Math.max(0, matches.length - 1));
  function run(command?: Command) {
    if (!command) return;
    if (command.label === helpCommand) {
      command.run();
      return;
    }
    pending.current = command.run;
    dialog.current?.close();
  }

  return <>
    <button type="button" className="command-trigger" aria-label="Open command palette" title="Search commands · Ctrl+K / ⌘K" onClick={open}>
      <MagnifyingGlass size={19}/>
    </button>
    <dialog ref={dialog} className="product-dialog command-palette" aria-labelledby="command-title" onClose={() => {
      setOpen(false);
      origin.current?.focus();
      const action = pending.current;
      pending.current = null;
      action?.();
    }}>
      <h2 id="command-title">{help ? "Keyboard shortcuts" : "Search commands"}</h2>
      {help ? <dl className="shortcut-list"><dt>Open command palette</dt><dd><kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>K</kbd></dd>
        <dt>Choose a command</dt><dd>↑ / ↓, then Enter</dd><dt>Close dialog or focus mode</dt><dd><kbd>Esc</kbd></dd>
        <dt>Resize a focused divider</dt><dd>← / →</dd></dl> : <>
        <input ref={input} aria-label="Find a command" role="combobox" aria-autocomplete="list" aria-expanded="true"
          aria-controls="intentforge-command-list" aria-activedescendant={matches.length ? `intentforge-command-${active}` : undefined}
          value={query} onChange={event => {setQuery(event.target.value); setSelected(0);}} onKeyDown={event => {
            if (event.key === "Enter") {event.preventDefault(); run(matches[active]);}
            if (matches.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
              event.preventDefault();
              const index = (active + (event.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length;
              setSelected(index);
              list.current?.children[index]?.scrollIntoView({block:"nearest"});
            }
          }}/>
        <div ref={list} id="intentforge-command-list" className="command-list" role="listbox" aria-label="Available commands">
          {matches.map((command,index) => <div role="option" id={`intentforge-command-${index}`} aria-selected={index===active}
            key={command.label} onMouseDown={event=>event.preventDefault()} onClick={()=>run(command)}>{command.label}</div>)}
        </div>
        {!matches.length && <p>No matching commands.</p>}
      </>}
      <form method="dialog"><button type="submit">Close</button></form>
    </dialog>
  </>;
}
