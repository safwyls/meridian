import { useEffect, useState } from "react";

// Kept on this device only (not synced with the other settings): a wall tablet wants it, a phone does not.
const KEY = "meridian-web-keep-awake";
const listeners = new Set<() => void>();
let lock: any = null;
let active = false;

export const wakeSupported = () => "wakeLock" in navigator && isSecureContext;
export const wakeWanted = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };

async function acquire() {
  if (!wakeSupported() || !wakeWanted() || document.visibilityState !== "visible" || lock) return;
  try {
    lock = await (navigator as any).wakeLock.request("screen");
    active = true;
    // The browser drops the lock whenever the app is hidden; note it so we can ask again on return.
    lock.addEventListener("release", () => { lock = null; active = false; listeners.forEach((f) => f()); });
  } catch { lock = null; active = false; }
  listeners.forEach((f) => f());
}
async function release() { try { await lock?.release(); } catch { /* already gone */ } lock = null; active = false; listeners.forEach((f) => f()); }

export function setWakeWanted(on: boolean) {
  try { on ? localStorage.setItem(KEY, "1") : localStorage.removeItem(KEY); } catch { /* ignore */ }
  on ? acquire() : release();
}
export function startWakeLock() {
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") acquire(); });
  // Some browsers only grant the lock after the person has touched the page.
  addEventListener("pointerdown", () => acquire(), { passive: true });
  acquire();
}
export function useWake() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  return { supported: wakeSupported(), wanted: wakeWanted(), active };
}
