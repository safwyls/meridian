import { useEffect, useRef, useState } from "react";
import { useStore } from "./store";

// Per device, like the wake lock: a wall tablet and a phone want different answers.
const KEY = "meridian-web-idle";
const listeners = new Set<() => void>();
const forced = new URLSearchParams(location.search).has("idle");   // ?demo&idle for screenshots
export const IDLE_CHOICES = [0, 1, 3, 5, 10, 30];

export function idleMinutes(): number {
  try { const v = localStorage.getItem(KEY); if (v !== null && IDLE_CHOICES.includes(Number(v))) return Number(v); } catch { /* ignore */ }
  return 3;
}
export function setIdleMinutes(m: number) { try { localStorage.setItem(KEY, String(m)); } catch { /* ignore */ } listeners.forEach((f) => f()); }
export function useIdleMinutes(): number {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  return idleMinutes();
}

// Someone watching a live camera is not idle, even with their hands off the screen.
const watching = () => Array.from(document.querySelectorAll("video")).some((v) => !v.paused && v.readyState > 2);

/** True once nothing has been touched for the chosen time. The second value wakes the app again. */
const GLANCE_MS = 30000;
export function useIdle(): [boolean, (glance?: boolean) => void] {
  const mins = useIdleMinutes();
  const [idle, setIdle] = useState(forced);
  const rearm = useRef((_ms?: number) => {});
  useEffect(() => {
    if (!mins) { setIdle(false); return; }
    let t = 0;
    const fire = () => {
      if (document.visibilityState !== "visible" || watching()) { arm(); return; }
      useStore.setState({ moreInfo: null, deviceSheet: null });   // come back to a clean page, not a stale sheet
      setIdle(true);
    };
    const arm = (ms = mins * 60000) => { clearTimeout(t); t = window.setTimeout(fire, ms); };
    const touched = () => arm();
    const events = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"];
    events.forEach((e) => addEventListener(e, touched, { passive: true, capture: true }));
    arm(); rearm.current = arm;
    return () => { rearm.current = () => {}; clearTimeout(t); events.forEach((e) => removeEventListener(e, touched, { capture: true })); };
  }, [mins]);
  // Waking restarts the countdown itself: a wake from the camera comes with no touch to do it.
  // A camera wake only gets a short look (someone may just be walking past); the first touch restores the full time.
  return [idle, (glance) => { setIdle(false); rearm.current(glance ? GLANCE_MS : undefined); }];
}
