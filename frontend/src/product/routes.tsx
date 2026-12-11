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

type PreviewOrigin={destination:keyof typeof paths;x:number;y:number};
let previewOrigin:PreviewOrigin|undefined;

export function takePreviewOrigin(destination:Destination) {
  const origin=previewOrigin;
  previewOrigin=undefined;
  return origin?.destination===destination ? origin : undefined;
}

export function goTo(to: keyof typeof paths, preview?:HTMLElement) {
  if (location.pathname !== paths[to] || location.hash) {
    const bounds=preview?.getBoundingClientRect();
    previewOrigin=bounds ? {destination:to,x:bounds.left,y:bounds.top} : undefined;
    history.pushState(null, "", paths[to]);
    dispatchEvent(new PopStateEvent("popstate"));
  }
  window.scrollTo({ top: 0, behavior: "instant" });
}

export function Link({ to, onClick, fromPreview, ...props }: ComponentProps<"a"> & { to: keyof typeof paths; fromPreview?:boolean }) {
  return <a {...props} href={paths[to]} onClick={event => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || props.target) return;
    event.preventDefault();
    goTo(to,fromPreview ? event.currentTarget : undefined);
  }} />;
}
