import {
  createConnection, getAuth, subscribeEntities, subscribeConfig, getUser, callService as hassCall,
  ERR_INVALID_AUTH, ERR_HASS_HOST_REQUIRED, type Auth, type AuthData,
} from "home-assistant-js-websocket";
import { toast } from "sonner";
import { DEFAULT_PREFS, useStore } from "./store";
import type { Prefs } from "./types";
import { demoCall, demoStart, demoWs } from "./demo";

const TOKENS_KEY = "meridian-web-tokens";
const PREFS_KEY = "meridian-web";
const params = new URLSearchParams(location.search);

function hassUrl(): string {
  // Served from Home Assistant's /local/ route, so the instance is this origin.
  // ?hass=http://host:8123 overrides it for development.
  const override = params.get("hass") || localStorage.getItem("meridian-web-hass");
  if (override) { localStorage.setItem("meridian-web-hass", override); return override.replace(/\/$/, ""); }
  return location.origin;
}

const NO_BORROW = "meridian-web-own-login";
const saveTokens = (t: AuthData | null) => { try { t ? localStorage.setItem(TOKENS_KEY, JSON.stringify(t)) : localStorage.removeItem(TOKENS_KEY); } catch { /* private mode */ } };
/**
 * Home Assistant's own front end keeps its sign-in in this browser under the same address. When it is there,
 * use it instead of sending the person through the login page again. That page belongs to Home Assistant, sits
 * outside this app's folder, and an installed app that wanders onto it can end up on the Home Assistant dashboard.
 */
function borrowTokens(): AuthData | undefined {
  try {
    if (localStorage.getItem(NO_BORROW)) return undefined;
    const raw = localStorage.getItem("hassTokens") || sessionStorage.getItem("hassTokens");
    const t = raw ? (JSON.parse(raw) as AuthData) : undefined;
    if (t?.refresh_token && new URL(t.hassUrl).origin === location.origin && t.clientId === `${location.origin}/`) return t;
  } catch { /* ignore */ }
  return undefined;
}
const loadTokens = async () => {
  try { const t = localStorage.getItem(TOKENS_KEY); if (t) return JSON.parse(t) as AuthData; } catch { /* ignore */ }
  const b = borrowTokens();
  if (b) { try { localStorage.setItem("meridian-web-borrowed", "1"); } catch { /* ignore */ } }
  return b;
};

let auth: Auth | null = null;

export async function start() {
  const set = useStore.setState;
  if (params.has("demo")) { demoStart(); return; }
  const url = hassUrl();
  set({ hassUrl: url });
  try {
    try {
      auth = await getAuth({ hassUrl: url, saveTokens, loadTokens });
    } catch (e) {
      if (e === ERR_HASS_HOST_REQUIRED) throw e;
      saveTokens(null);
      auth = await getAuth({ hassUrl: url, saveTokens, loadTokens });
    }
    // Drop the one-time sign-in code from the address bar.
    if (params.has("auth_callback")) { history.replaceState(null, "", location.pathname + location.hash); try { localStorage.removeItem("meridian-web-borrowed"); } catch { /* ignore */ } }
    const conn = await createConnection({ auth });
    set({ conn });
    conn.addEventListener("disconnected", () => set({ status: "reconnecting" }));
    conn.addEventListener("ready", () => { set({ status: "ready" }); loadRegistries(); });
    conn.addEventListener("reconnect-error", (_c, err) => { if (err === ERR_INVALID_AUTH) { saveTokens(null); try { localStorage.setItem(NO_BORROW, "1"); } catch { /* ignore */ } location.reload(); } });

    subscribeEntities(conn, (states) => set({ states: states as any }));
    subscribeConfig(conn, (config) => set({ config }));
    getUser(conn).then((user) => set({ user }));
    await Promise.all([loadRegistries(), loadPrefs()]);
    for (const ev of ["area_registry_updated", "device_registry_updated", "entity_registry_updated", "floor_registry_updated"]) {
      conn.subscribeEvents(() => scheduleRegistryReload(), ev).catch(() => {});
    }
    conn.subscribeMessage<any>((msg) => {
      const cur = { ...Object.fromEntries(useStore.getState().notifications.map((n) => [n.notification_id, n])) };
      if (msg.type === "current") Object.keys(cur).forEach((k) => delete cur[k]);
      if (msg.type === "removed") Object.keys(msg.notifications || {}).forEach((k) => delete cur[k]);
      else Object.assign(cur, msg.notifications || {});
      set({ notifications: Object.values(cur) });
    }, { type: "persistent_notification/subscribe" }).catch(() => {});
    ws<any[]>({ type: "lovelace/dashboards/list" }).then((dashboards) => set({ dashboards: dashboards || [] })).catch(() => {});
    set({ status: "ready" });
  } catch (e: any) {
    if (e === ERR_INVALID_AUTH) { saveTokens(null); try { if (localStorage.getItem("meridian-web-borrowed")) { localStorage.removeItem("meridian-web-borrowed"); localStorage.setItem(NO_BORROW, "1"); } } catch { /* ignore */ } location.reload(); return; }
    set({ status: "error", error: typeof e === "number" ? `Could not reach Home Assistant at ${url} (code ${e}).` : String(e?.message || e) });
  }
}

let reloadTimer: number | undefined;
function scheduleRegistryReload() { clearTimeout(reloadTimer); reloadTimer = window.setTimeout(loadRegistries, 500); }

async function loadRegistries() {
  const [areas, devices, entities, floors] = await Promise.all([
    ws<any[]>({ type: "config/area_registry/list" }),
    ws<any[]>({ type: "config/device_registry/list" }),
    ws<any[]>({ type: "config/entity_registry/list" }),
    ws<any[]>({ type: "config/floor_registry/list" }).catch(() => []),
  ]);
  useStore.setState({
    areas: [...areas].sort((a, b) => a.name.localeCompare(b.name)),
    floors: [...floors].sort((a, b) => (b.level ?? 0) - (a.level ?? 0)),
    devices: Object.fromEntries(devices.map((d) => [d.id, d])),
    registry: Object.fromEntries(entities.map((e) => [e.entity_id, e])),
  });
}

async function loadPrefs() {
  let prefs: Prefs = DEFAULT_PREFS;
  try { const local = localStorage.getItem(PREFS_KEY); if (local) prefs = { ...prefs, ...JSON.parse(local) }; } catch { /* ignore */ }
  try {
    const remote = await ws<any>({ type: "frontend/get_user_data", key: PREFS_KEY });
    if (remote?.value) prefs = { ...DEFAULT_PREFS, ...remote.value };
  } catch { /* older cores */ }
  useStore.setState({ prefs });
}

let prefsTimer: number | undefined;
export function setPrefs(patch: Partial<Prefs>) {
  const prefs = { ...useStore.getState().prefs, ...patch };
  useStore.setState({ prefs });
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* ignore */ }
  if (useStore.getState().demo) return;
  // Stored in Home Assistant against your user, so every device shares favourites and theme.
  clearTimeout(prefsTimer);
  prefsTimer = window.setTimeout(() => ws({ type: "frontend/set_user_data", key: PREFS_KEY, value: prefs }).catch(() => {}), 600);
}

export function ws<T = any>(msg: Record<string, any> & { type: string }): Promise<T> {
  const { conn, demo } = useStore.getState();
  if (demo) return demoWs(msg) as Promise<T>;
  if (!conn) return Promise.reject(new Error("Not connected"));
  return conn.sendMessagePromise<T>(msg as any);
}

export async function call(domain: string, service: string, data: Record<string, any> = {}, target?: Record<string, any>, returnResponse = false): Promise<any> {
  const { conn, demo } = useStore.getState();
  try {
    if (demo) return demoCall(domain, service, data, target);
    if (!conn) throw new Error("Not connected");
    return await hassCall(conn, domain, service, data, target as any, returnResponse);
  } catch (e: any) {
    toast.error(`${domain}.${service} failed`, { description: e?.message || String(e) });
    throw e;
  }
}

/** Call a service on one entity. */
export const act = (entityId: string, service: string, data: Record<string, any> = {}, domain?: string) =>
  call(domain || entityId.split(".")[0], service, data, { entity_id: entityId }).catch(() => {});

export function subscribe<T>(msg: Record<string, any> & { type: string }, cb: (m: T) => void): () => void {
  const { conn, demo } = useStore.getState();
  if (demo) { demoWs({ ...msg, _subscribe: true }).then((m) => m && cb(m as T)); return () => {}; }
  if (!conn) return () => {};
  let unsub: (() => void) | undefined; let dead = false;
  conn.subscribeMessage<T>(cb, msg as any).then((u) => { if (dead) u(); else unsub = u; }).catch(() => {});
  return () => { dead = true; unsub?.(); };
}

/** Absolute URL for a Home Assistant path such as an entity_picture. */
export function url(path: string | undefined | null): string | undefined {
  if (!path) return undefined;
  if (/^(https?:|data:|blob:)/.test(path)) return path;
  return useStore.getState().hassUrl + path;
}

export async function signOut() {
  // A sign-in borrowed from Home Assistant's own front end is not ours to revoke: that would sign Home Assistant out too.
  const borrowed = localStorage.getItem("meridian-web-borrowed");
  if (!borrowed) { try { await auth?.revoke(); } catch { /* ignore */ } }
  saveTokens(null);
  try { localStorage.removeItem("meridian-web-borrowed"); localStorage.setItem(NO_BORROW, "1"); } catch { /* ignore */ }
  location.reload();
}
