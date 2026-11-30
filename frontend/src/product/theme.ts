import { useEffect, useState } from "react";

export type Theme = "light"|"dark"|"system";
const key="intentforge.theme";
export const themeEvent="intentforge:theme";

function preference():Theme {
  try {
    const value=localStorage.getItem(key);
    return value==="light" || value==="dark" ? value : "system";
  } catch {return "system";}
}

export function useAppearance() {
  const [theme,setTheme]=useState<Theme>(preference);
  useEffect(()=>{
    const media=matchMedia("(prefers-color-scheme: dark)");
    const apply=()=>{
      const color=theme==="dark" || theme==="system" && media.matches ? "dark" : "light";
      const root=document.documentElement;
      if (root.dataset.theme===color) return;
      root.dataset.theme=color;
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content",color==="dark"?"#11141b":"#ffffff");
      document.dispatchEvent(new Event(themeEvent));
    };
    apply();
    media.addEventListener("change",apply);
    return ()=>media.removeEventListener("change",apply);
  },[theme]);
  function choose(value:Theme) {
    setTheme(value);
    try {localStorage.setItem(key,value);} catch { /* Appearance still works for this session. */ }
  }
  return [theme,choose] as const;
}
