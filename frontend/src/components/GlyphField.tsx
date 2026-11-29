import { useEffect, useRef } from "react";

// Rasterize the nearest surface at each type cell so rear glyphs never bleed through.
export function GlyphField() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const render = () => {
      const size = canvas.clientWidth;
      if (!size) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = canvas.height = Math.round(size * ratio);
      ctx.setTransform(canvas.width / 520, 0, 0, canvas.height / 520, 0, 0);
      const depth = new Float32Array(100 * 100).fill(-Infinity);
      const values = new Float32Array(depth.length);
      for (let u = 0; u < Math.PI * 2; u += 0.014)
        for (let v = 0; v < Math.PI * 2; v += 0.035) {
          const cu = Math.cos(u),
            su = Math.sin(u),
            cv = Math.cos(v),
            sv = Math.sin(v);
          const r = 1.21 + 0.48 * cv,
            x = r * cu,
            y = r * su,
            z = 0.48 * sv + 0.26 * Math.sin(2 * u);
          const yy = y * 0.57 - z * 0.82,
            zz = y * 0.82 + z * 0.57;
          const col = Math.round(50 + (x * 0.83 - yy * 0.56) * 26),
            row = Math.round(50 + (x * 0.56 + yy * 0.83) * 26);
          const index = row * 100 + col;
          if (zz > depth[index]) {
            depth[index] = zz;
            values[index] = Math.max(
              0,
              Math.min(
                1,
                0.49 + (cu * cv * 0.25 + su * cv * 0.58 - sv * 0.34) * 0.7,
              ),
            );
          }
        }
      const glyphs = ".:;+=ox%#@";
      ctx.font = "bold 7.7px monospace";
      ctx.textAlign = "center";
      for (let i = 0; i < depth.length; i++)
        if (depth[i] !== -Infinity) {
          const value = values[i];
          ctx.fillStyle = `rgba(36,38,33,${0.28 + value * 0.72})`;
          ctx.fillText(
            glyphs[Math.round(value * (glyphs.length - 1))],
            (i % 100) * 5.2,
            Math.floor(i / 100) * 5.2,
          );
        }
    };
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    render();
    return () => observer.disconnect();
  }, []);
  return (
    <figure
      className="if-figure"
      aria-label="A torus rendered from compiler-like glyphs"
    >
      <div className="if-plot">
        <i />
        <i />
        <i />
        <i />
        <canvas ref={ref} aria-hidden="true" />
      </div>
      <figcaption>
        <span className="if-led" /> FIG 01 <b>/</b> INTENT FIELD
      </figcaption>
    </figure>
  );
}
