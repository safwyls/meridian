// Meridian service worker. Caches the app's own files so it opens instantly and can be installed.
// It never touches Home Assistant's API, sign-in or websocket: those are outside its folder.
const CACHE = "meridian-shell-v1";
const SCOPE = new URL("./", self.location).pathname;

async function cacheShell() {
  const cache = await caches.open(CACHE);
  const res = await fetch("./index.html", { cache: "no-store" });
  if (!res.ok) return;
  const html = await res.clone().text();
  await cache.put("./index.html", res);
  // Pick up the hashed script and stylesheet the page refers to, plus the icons.
  const assets = [...html.matchAll(/(?:src|href)="\.\/([^"]+\.(?:js|css|svg|png|webmanifest))"/g)].map((m) => "./" + m[1]);
  await Promise.all(assets.map((a) => cache.add(a).catch(() => {})));
  // Drop files from older builds.
  const keep = new Set(["./index.html", ...assets].map((a) => new URL(a, self.location).href));
  for (const req of await cache.keys()) if (!keep.has(req.url) && /\/index-[^/]+\.(js|css)$/.test(req.url)) await cache.delete(req);
}

self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(cacheShell()); });
self.addEventListener("activate", (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== CACHE && k.startsWith("meridian-")) await caches.delete(k); await self.clients.claim(); })()));

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return;
  const isPage = e.request.mode === "navigate" || url.pathname.endsWith("/index.html") || url.pathname === SCOPE;
  if (isPage) {
    // Page: network first so a new build shows up straight away; cached copy when the network is down.
    e.respondWith((async () => {
      try { const res = await fetch(e.request, { cache: "no-store" }); if (res.ok) { (await caches.open(CACHE)).put("./index.html", res.clone()); e.waitUntil(cacheShell()); } return res; }
      catch { return (await caches.match("./index.html")) || Response.error(); }
    })());
    return;
  }
  // Hashed assets and fonts never change under the same name: cache first.
  e.respondWith((async () => {
    const hit = await caches.match(e.request);
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok && res.type === "basic") (await caches.open(CACHE)).put(e.request, res.clone());
    return res;
  })());
});
