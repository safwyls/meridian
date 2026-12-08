import { useEffect, useState } from "react";

// Wake the idle screen when the front camera sees movement. Per device, and the camera only runs while idle.
const KEY = "meridian-web-approach";
const listeners = new Set<() => void>();
export type Sense = "off" | "low" | "normal" | "high";
/** Share of the picture that has to change, and how many samples in a row, before it counts as someone approaching. */
const LEVELS: Record<Exclude<Sense, "off">, { area: number; runs: number }> = { low: { area: 0.1, runs: 2 }, normal: { area: 0.04, runs: 2 }, high: { area: 0.015, runs: 1 } };

export const approachSupported = () => isSecureContext && !!navigator.mediaDevices?.getUserMedia;
export function approachSense(): Sense {
  try { const v = localStorage.getItem(KEY) as Sense | null; if (v && (v === "off" || v in LEVELS)) return v; } catch { /* ignore */ }
  return "off";
}
const store = (v: Sense) => { try { localStorage.setItem(KEY, v); } catch { /* ignore */ } listeners.forEach((f) => f()); };
const open = () => navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 160 }, height: { ideal: 120 }, frameRate: { ideal: 5 } } });

/** Turning it on asks for the camera straight away, so the permission prompt appears in Settings and not on the idle screen. */
export async function setApproachSense(v: Sense): Promise<boolean> {
  if (v === "off") { store(v); return true; }
  if (!approachSupported()) return false;
  try { (await open()).getTracks().forEach((t) => t.stop()); } catch { store("off"); return false; }
  store(v); return true;
}
export function useApproachSense(): Sense {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  return approachSense();
}

const W = 48, H = 36, EVERY = 400, SETTLE = 5, DELTA = 22;

/** Watches the camera until something moves, then calls onMotion once. Returns a function that stops it and frees the camera. */
export function watchForApproach(onMotion: () => void): () => void {
  const sense = approachSense();
  if (sense === "off" || !approachSupported()) return () => {};
  const level = LEVELS[sense];
  let stream: MediaStream | null = null, timer = 0, stopped = false, prev: Float32Array | null = null, seen = 0, runs = 0;
  const video = document.createElement("video"); video.muted = true; video.playsInline = true;
  const ctx = Object.assign(document.createElement("canvas"), { width: W, height: H }).getContext("2d", { willReadFrequently: true })!;
  const stop = () => { stopped = true; clearInterval(timer); stream?.getTracks().forEach((t) => t.stop()); video.srcObject = null; };
  const sample = () => {
    if (video.readyState < 2) return;
    ctx.drawImage(video, 0, 0, W, H);
    const d = ctx.getImageData(0, 0, W, H).data, cur = new Float32Array(W * H);
    let mean = 0;
    for (let i = 0; i < cur.length; i++) { cur[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]; mean += cur[i]; }
    mean /= cur.length;
    for (let i = 0; i < cur.length; i++) cur[i] -= mean;   // ignore the whole picture brightening or dimming (auto exposure, a lamp)
    const last = prev; prev = cur;
    if (!last || ++seen < SETTLE) return;                    // let exposure settle after the camera opens
    let changed = 0;
    for (let i = 0; i < cur.length; i++) if (Math.abs(cur[i] - last[i]) > DELTA) changed++;
    runs = changed / cur.length >= level.area ? runs + 1 : 0;
    if (runs >= level.runs) { stop(); onMotion(); }
  };
  open().then((s) => {
    if (stopped) { s.getTracks().forEach((t) => t.stop()); return; }
    stream = s; video.srcObject = s; video.play().catch(() => {});
    timer = window.setInterval(sample, EVERY);
  }).catch(() => { /* permission withdrawn or camera busy: the tap still works */ });
  return stop;
}
