export function saveFile(content: Blob, filename: string) {
  const url = URL.createObjectURL(content);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url),1000);
}

type GraphViewport = Pick<DOMRect, "x" | "y" | "width" | "height">;

export async function exportGraph(svg: SVGSVGElement, format: "svg"|"png", scope: "graph"|"viewport",
  title = "Control-flow graph · arrows show transfers · rounded nodes show statements · diamonds show decisions",
  filename = "intentforge-control-flow", viewport?: GraphViewport) {
  const image = svg.cloneNode(true) as SVGSVGElement;
  const view = scope === "viewport" && viewport ? viewport : svg.viewBox.baseVal;
  image.setAttribute("viewBox", `${view.x} ${view.y} ${view.width} ${view.height}`);
  const width = Math.min(2048,Math.max(360,Math.round(view.width)));
  const height = Math.min(2048,Math.max(240,Math.round(view.height)));
  image.setAttribute("width",String(width));
  image.setAttribute("height",String(height));
  image.removeAttribute("tabindex");
  const cloneNodes = image.querySelectorAll("*");
  svg.querySelectorAll("*").forEach((element,i)=>{
    const style = getComputedStyle(element);
    const copy = cloneNodes[i];
    copy.removeAttribute("tabindex");
    copy.setAttribute("style",["color","font-family","font-size","font-weight","fill","stroke","stroke-width",
      "stroke-dasharray","paint-order","opacity"].map(name=>`${name}:${style.getPropertyValue(name)}`).join(";"));
  });
  const ns = "http://www.w3.org/2000/svg";
  const backdrop = document.createElementNS(ns,"rect");
  backdrop.setAttribute("x",String(view.x));
  backdrop.setAttribute("y",String(view.y));
  backdrop.setAttribute("width",String(view.width));
  backdrop.setAttribute("height",String(view.height));
  const theme = getComputedStyle(svg);
  backdrop.setAttribute("fill",theme.getPropertyValue("--background-paper").trim() || "white");
  image.prepend(backdrop);
  if (scope === "graph") image.querySelector("[data-graph-transform]")?.removeAttribute("transform");
  const description = document.createElementNS(ns,"text");
  description.setAttribute("x",String(view.x + 10));
  description.setAttribute("y",String(view.y + 14));
  description.setAttribute("font-size","11");
  description.setAttribute("fill",theme.getPropertyValue("--ink").trim() || "black");
  description.textContent = title;
  image.append(description);
  const xml = new XMLSerializer().serializeToString(image);
  const source = new Blob([xml],{type:"image/svg+xml;charset=utf-8"});
  if (format === "svg") { saveFile(source,filename+".svg"); return; }
  const url = URL.createObjectURL(source);
  try {
    const raster = new Image();
    raster.src=url;
    await raster.decode();
    const canvas = document.createElement("canvas");
    canvas.width=width; canvas.height=height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    context.drawImage(raster,0,0,width,height);
    const png = await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/png"));
    if (!png) throw new Error("PNG encoding unavailable");
    saveFile(png,filename+".png");
  } finally { URL.revokeObjectURL(url); }
}
