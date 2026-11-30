import { useEffect, useState } from "react";

export const motionQuery = "(prefers-reduced-motion: reduce)";

export function useReducedMotion() {
  const [reduced, setReduced] = useState(() => matchMedia(motionQuery).matches);
  useEffect(() => {
    const media = matchMedia(motionQuery);
    const change = () => setReduced(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  return reduced;
}

export function watchFrame(target: EventTarget, type: string, update: () => void) {
  let scheduled = 0;
  const schedule = () => {
    if (scheduled) return;
    scheduled = requestAnimationFrame(() => { scheduled = 0; update(); });
  };
  update();
  target.addEventListener(type, schedule, { passive: true });
  return () => {
    target.removeEventListener(type, schedule);
    cancelAnimationFrame(scheduled);
  };
}
