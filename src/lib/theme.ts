import { useEffect, useState } from "react";
import { useStore } from "./store";

// Same accent names as the wall panel. [dark theme shade, light theme shade, second glow colour]
export const ACCENTS: Record<string, [string, string, string]> = {
  amber: ["#f0a23b", "#b86a00", "#3f7fb8"], coral: ["#f4795c", "#c9482b", "#4c6fc4"], rose: ["#ef6f9a", "#c23b6b", "#5a78d6"],
  violet: ["#a58bf5", "#6a4bd1", "#d0728c"], blue: ["#6aa6f5", "#2a69c7", "#c98548"], cyan: ["#55c6dc", "#12809a", "#c9a14a"],
  teal: ["#4cc4a8", "#128a70", "#c98a56"], green: ["#7cc66a", "#3b8a2b", "#4a9bc9"], mono: ["#d5dbe6", "#3a4352", "#7d8aa0"],
};

export function useTheme() {
  const prefs = useStore((s) => s.prefs);
  const sun = useStore((s) => s.states["sun.sun"]?.state);
  const [system, setSystem] = useState(() => matchMedia("(prefers-color-scheme: light)").matches);
  useEffect(() => { const m = matchMedia("(prefers-color-scheme: light)"); const f = () => setSystem(m.matches); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
  const light = prefs.theme === "light" || (prefs.theme === "auto" && system) || (prefs.theme === "sun" && (sun ? sun === "above_horizon" : system));
  useEffect(() => {
    const root = document.documentElement, a = ACCENTS[prefs.accent] || ACCENTS.amber;
    root.dataset.theme = light ? "light" : "dark";
    root.style.setProperty("--accent", light ? a[1] : a[0]);
    root.style.setProperty("--glow-b", a[2]);
    root.style.setProperty("--on-accent", light ? "#ffffff" : "#15120a");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", light ? "#edf0f5" : "#131822");
  }, [light, prefs.accent]);
  return light;
}
