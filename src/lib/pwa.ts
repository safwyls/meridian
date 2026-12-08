import { useEffect, useState } from "react";

// Chrome hands us the install prompt once; keep it until the person asks for it.
let deferred: any = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());

export function registerPwa() {
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; notify(); });
  addEventListener("appinstalled", () => { deferred = null; notify(); });
  // Service workers only run on https or localhost. On plain http this is skipped and the app works as a normal page.
  if ("serviceWorker" in navigator && isSecureContext && !new URLSearchParams(location.search).has("demo")) {
    addEventListener("load", () => navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {}));
  }
}

/**
 * Home Assistant serves /local/ files with a month-long cache lifetime, so a browser can keep showing an old
 * build. Ask the server which script the current page should load; if it differs from ours, reload once.
 */
export async function checkForUpdate(auto: boolean, onFound?: () => void) {
  try {
    const mine = [...document.scripts].map((s) => s.src.split("/").pop()).find((n) => n && /^index-.*\.js$/.test(n));
    if (!mine) return;
    const html = await fetch("./index.html", { cache: "no-store" }).then((r) => (r.ok ? r.text() : ""));
    const latest = html.match(/index-[^"']+\.js/)?.[0];
    if (!latest || latest === mine) return;
    if (auto && sessionStorage.getItem("meridian-reloaded-for") !== latest) { sessionStorage.setItem("meridian-reloaded-for", latest); location.reload(); return; }
    onFound?.();
  } catch { /* offline: keep what we have */ }
}

export function usePwa() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return {
    secure: isSecureContext, standalone, ios, canPrompt: !!deferred,
    install: async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice.catch(() => {}); deferred = null; notify(); },
  };
}
