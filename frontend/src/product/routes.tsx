import type { ComponentProps } from "react";

export const paths = {
  home: "/", compiler: "/compiler", intention: "/intention", research: "/research", examples: "/learn",
} as const;

export type Destination = keyof typeof paths | "missing";

export function readDestination(): Destination {
  const path = location.pathname.replace(/\/$/, "") || "/";
  if (path === "/workbench") return "compiler";
  const legacy = location.hash.slice(1);
  if (path === "/" && (legacy === "compiler" || legacy === "intention" || legacy === "research" || legacy === "examples")) return legacy;
  return (Object.keys(paths) as (keyof typeof paths)[]).find(page => paths[page] === path) ?? "missing";
}

export function goTo(to: keyof typeof paths) {
  if (location.pathname !== paths[to] || location.hash) {
    history.pushState(null, "", paths[to]);
    dispatchEvent(new PopStateEvent("popstate"));
  }
  window.scrollTo({ top: 0, behavior: "instant" });
}

export function Link({ to, onClick, ...props }: ComponentProps<"a"> & { to: keyof typeof paths }) {
  return <a {...props} href={paths[to]} onClick={event => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || props.target) return;
    event.preventDefault();
    goTo(to);
  }} />;
}
