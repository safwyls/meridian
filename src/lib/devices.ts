// The house as devices, not entities. One device becomes one "unit" with a primary control,
// a few readings worth showing, and everything else tucked behind its details.
import { useMemo } from "react";
import { useStore } from "./store";
import { domainOf, NO_UI_DOMAINS } from "./entity";
import type { HassEntity, RegEntity } from "./types";

export type Kind = "light" | "climate" | "camera" | "printer" | "charger" | "switch" | "appliance" | "cover" | "lock" | "sensor" | "other";
export interface Unit {
  key: string; name: string; areaId: string | null; deviceId?: string;
  entities: string[]; primary?: string; kind: Kind;
  members?: string[];            // light groups: the lights they control
  parts?: Record<string, string>; // printers and chargers: role -> entity id
  linked?: string[];             // printers: AMS unit keys
}
export interface MediaGroup { key: string; name: string; areaId: string | null; members: string[] }

const blank = (s: string | undefined) => s === undefined || ["unavailable", "unknown", "", "none"].includes(String(s).toLowerCase());
export const isSegment = (id: string) => /_segment_\d+$/.test(id);
const PRIMARY_ORDER = ["climate", "humidifier", "water_heater", "vacuum", "lawn_mower", "alarm_control_panel", "lock", "cover", "valve", "fan", "camera", "light", "switch"];
const KIND: Record<string, Kind> = { climate: "climate", humidifier: "appliance", water_heater: "climate", vacuum: "appliance", lawn_mower: "appliance", alarm_control_panel: "lock", lock: "lock", cover: "cover", valve: "cover", fan: "appliance", camera: "camera", light: "light", switch: "switch" };
const NOISE = /(ip address|serial|firmware|uptime|rssi|wi-?fi|signal|ssid|mac address|version|last seen|request platform|mqtt|developer|sd card|download|gcode|external ip|bluetooth|pairing|nozzle (size|type)|bed type|total usage|priority status|schedule status)/i;

const regName = (r: RegEntity | undefined) => ((r as any)?.name || (r as any)?.original_name || "") as string;

export function buildUnits(): { units: Unit[]; media: MediaGroup[] } {
  const { states, registry, devices, prefs } = useStore.getState();
  const byDevice = new Map<string, string[]>();
  const loose: string[] = [];
  const mediaIds: string[] = [];
  for (const id of Object.keys(states)) {
    const d = domainOf(id), r = registry[id];
    if (NO_UI_DOMAINS.has(d) || r?.hidden_by || r?.disabled_by || prefs.hidden.includes(id)) continue;
    if (d === "media_player") { mediaIds.push(id); continue; }
    if (r?.device_id && devices[r.device_id]) (byDevice.get(r.device_id) || byDevice.set(r.device_id, []).get(r.device_id)!).push(id);
    else loose.push(id);
  }
  const areaOf = (id: string) => registry[id]?.area_id || (registry[id]?.device_id ? devices[registry[id].device_id!]?.area_id ?? null : null);
  const units: Unit[] = [];

  for (const [deviceId, ids] of byDevice) {
    const dev = devices[deviceId];
    const name = dev.name_by_user || dev.name || "Device";
    const u: Unit = { key: deviceId, deviceId, name, areaId: dev.area_id ?? null, entities: ids.sort(), kind: "other" };
    const find = (re: RegExp) => ids.find((i) => re.test(i));
    const status = find(/_print_status$/), progress = find(/_print_progress$/);
    const charging = find(/_charging_status$/), power = find(/_power_output$/);
    if (status && progress) {
      u.kind = "printer";
      u.parts = { status, progress, remaining: find(/_remaining_time$/)!, layer: find(/_current_layer$/)!, layers: find(/_total_layer_count$/)!, nozzle: find(/_nozzle_temperature$/)!, bed: find(/_bed_temperature$/)!, chamber: find(/_chamber_temperature$/)!, task: find(/_task_name$/)!, cover: ids.find((i) => /^image\..*cover/.test(i))!, camera: ids.find((i) => i.startsWith("camera."))!, light: ids.find((i) => i.startsWith("light."))!, error: find(/_print_error$/)!, hms: find(/_hms_errors$/)!, stage: find(/_current_stage$/)!, speed: find(/_speed_profile$/)!, end: find(/_end_time$/)! };
    } else if (charging && power) {
      u.kind = "charger";
      u.parts = { status: charging, power, energy: find(/_energy_output$/)!, miles: find(/_miles_added$/)!, cost: find(/_charge_cost$/)!, time: find(/_charging_time$/)!, cable: find(/_charging_cable$/)!, start: find(/start_charging$/)!, stop: find(/stop_charging$/)!, limit: find(/amperage_limit$/)!, state: find(/_charger_state$/)! };
    } else {
      for (const d of PRIMARY_ORDER) {
        let cands = ids.filter((i) => domainOf(i) === d && !registry[i]?.entity_category && !(d === "light" && isSegment(i)));
        if (!cands.length) continue;
        if (d === "switch") {
          const main = cands.find((i) => !regName(registry[i])) || cands.find((i) => /power/i.test(regName(registry[i]) + i)) || (cands.length === 1 ? cands[0] : undefined);
          if (!main) continue;
          cands = [main];
        }
        if (d === "camera") cands.sort((a, b) => Number(blank(states[a]?.state)) - Number(blank(states[b]?.state)));
        u.primary = cands[0]; u.kind = KIND[d];
        break;
      }
      // Nothing left but service buttons and remotes (a media box whose players were merged above): not worth a card.
      if (!u.primary && ids.every((i) => ["button", "remote", "event", "update", "input_button"].includes(domainOf(i)))) continue;
      if (!u.primary) u.kind = ids.some((i) => ["switch", "button", "select", "number"].includes(domainOf(i)) && !registry[i]?.entity_category) ? "appliance" : "sensor";
    }
    units.push(u);
  }
  // AMS units ride along with their printer ("X1C_AMS" belongs to "X1C").
  for (const p of units.filter((u) => u.kind === "printer")) {
    p.linked = units.filter((u) => u !== p && u.name.toLowerCase().startsWith(p.name.toLowerCase() + "_")).map((u) => u.key);
  }
  const linked = new Set(units.flatMap((u) => u.linked || []));
  for (const u of units) if (linked.has(u.key)) u.kind = "other";

  // Entities with no device: helpers, groups, scenes. Each stands alone.
  for (const id of loose) {
    const d = domainOf(id), e = states[id];
    if (["scene", "script", "automation", "update", "person", "device_tracker", "sun", "weather", "todo", "event", "button", "remote", "zone"].includes(d)) continue;
    const members = Array.isArray(e.attributes.entity_id) ? (e.attributes.entity_id as string[]) : undefined;
    let areaId = areaOf(id);
    if (!areaId && members?.length) { const c: Record<string, number> = {}; members.forEach((m) => { const a = areaOf(m); if (a) c[a] = (c[a] || 0) + 1; }); areaId = Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null; }
    units.push({ key: id, name: e.attributes.friendly_name || id, areaId, entities: [id], primary: PRIMARY_ORDER.includes(d) ? id : undefined, kind: KIND[d] || (d === "sensor" || d === "binary_sensor" ? "sensor" : "other"), members });
  }

  // Media players: integrations each add their own entity for the same box. Merge by name.
  const groups = new Map<string, MediaGroup>();
  for (const id of mediaIds) {
    const name = (states[id].attributes.friendly_name || id) as string, key = name.toLowerCase().replace(/[^a-z0-9]/g, "");
    const g = groups.get(key) || groups.set(key, { key, name, areaId: null, members: [] }).get(key)!;
    g.members.push(id); g.areaId = g.areaId || areaOf(id);
  }
  return { units: units.sort((a, b) => a.name.localeCompare(b.name)), media: [...groups.values()].sort((a, b) => a.name.localeCompare(b.name)) };
}

/** "Garage Light Left" shown inside the Garage reads better as "Light Left". */
export function shortIn(name: string, prefix?: string): string {
  if (prefix && name.toLowerCase().startsWith(prefix.toLowerCase() + " ") && name.length > prefix.length + 1) { const r = name.slice(prefix.length + 1); return r.charAt(0).toUpperCase() + r.slice(1); }
  return name;
}

export function useUnits() {
  const registry = useStore((s) => s.registry), devices = useStore((s) => s.devices), hidden = useStore((s) => s.prefs.hidden);
  const n = useStore((s) => Object.keys(s.states).length);
  return useMemo(buildUnits, [registry, devices, hidden, n]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** A device is offline when nothing on it reports a real value. */
export function isOffline(u: Unit, states: Record<string, HassEntity>): boolean {
  if (u.primary) return blank(states[u.primary]?.state) && !["scene", "button"].includes(domainOf(u.primary));
  if (u.parts?.status) return blank(states[u.parts.status]?.state) || states[u.parts.status]?.state === "offline";
  const live = u.entities.filter((i) => !["button", "input_button", "event", "update"].includes(domainOf(i)));
  return live.length > 0 && live.every((i) => blank(states[i]?.state));
}

/** The handful of sensors on a device that are worth a glance. */
export function pickReadings(u: Unit, states: Record<string, HassEntity>, max = 4): string[] {
  const registry = useStore.getState().registry;
  const scored: [number, string][] = [];
  for (const id of u.entities) {
    const d = domainOf(id), e = states[id];
    if (id === u.primary || !e || (d !== "sensor" && d !== "binary_sensor") || blank(e.state) || registry[id]?.entity_category) continue;
    const label = `${regName(registry[id])} ${e.attributes.friendly_name || ""}`;
    if (NOISE.test(label)) continue;
    if (d === "sensor" && /status$/i.test(label.trim()) && /^(available|connected|normal|ok|online)$/i.test(e.state)) continue;
    let s = 0;
    const dc = e.attributes.device_class;
    if (["temperature", "humidity", "battery", "power", "energy", "carbon_dioxide", "illuminance", "pressure", "pm25", "weight"].includes(dc)) s += 4;
    if (e.attributes.unit_of_measurement) s += 2;
    if (/status|state|level|remaining|weight|visits/i.test(label)) s += 2;
    if (d === "binary_sensor") s += e.state === "on" && ["problem", "moisture", "smoke", "gas", "safety", "battery", "door", "window", "occupancy", "motion"].includes(dc) ? 5 : dc && e.state === "on" ? 1 : -3;
    if (dc === "timestamp" || dc === "duration") s -= 2;
    if (!isNaN(Number(e.state)) && Number(e.state) === 0 && !["temperature", "humidity", "battery"].includes(dc)) s -= 1;
    scored.push([s, id]);
  }
  return scored.sort((a, b) => b[0] - a[0] || a[1].localeCompare(b[1])).slice(0, max).filter(([s]) => s > -2).map(([, id]) => id);
}

/** Controls on a device beyond its primary one, sorted into what to show and what to bury. */
export function splitEntities(u: Unit, states: Record<string, HassEntity>) {
  const registry = useStore.getState().registry;
  const out = { controls: [] as string[], sensors: [] as string[], config: [] as string[], diagnostic: [] as string[], segments: [] as string[] };
  for (const id of u.entities) {
    if (id === u.primary) continue;
    const d = domainOf(id), cat = registry[id]?.entity_category, label = `${regName(registry[id])} ${states[id]?.attributes.friendly_name || ""}`;
    if (isSegment(id)) out.segments.push(id);
    else if (cat === "diagnostic" || NOISE.test(label)) out.diagnostic.push(id);
    else if (cat === "config" || ["text", "number", "time", "date", "datetime"].includes(d)) out.config.push(id);
    else if (d === "sensor" || d === "binary_sensor" || d === "image" || d === "event") out.sensors.push(id);
    else out.controls.push(id);
  }
  return out;
}

/** Short label for an entity inside its device: "Back Left Downlight Status" -> "Status". */
export function labelIn(u: Unit | undefined, id: string): string {
  const { registry, states } = useStore.getState();
  const n = regName(registry[id]);
  if (n) return n.charAt(0).toUpperCase() + n.slice(1);
  const f = (states[id]?.attributes.friendly_name || id) as string;
  if (u && f.toLowerCase().startsWith(u.name.toLowerCase() + " ") && f.length > u.name.length + 1) { const r = f.slice(u.name.length + 1); return r.charAt(0).toUpperCase() + r.slice(1); }
  return f;
}

const RANK: Record<string, number> = { playing: 6, buffering: 6, paused: 5, on: 3, idle: 2, standby: 1, off: 1 };
// Integrations that report a playback session rather than the box itself. Their "paused" can outlive the TV being switched off.
const SESSION = new Set(["jellyfin", "plex", "emby", "music_assistant", "spotify"]);
// Integrations that drive the box with remote-control key presses, which works whatever app is in front.
const KEYS = new Set(["androidtv_remote", "androidtv"]);
const PLAYBACK = ["playing", "paused", "buffering"];
/** Which member of a media group to read from, send play and pause to, set volume on, and switch off. */
export function mediaRoles(g: MediaGroup, states: Record<string, HassEntity>) {
  const reg = useStore.getState().registry, plat = (e: HassEntity) => reg[e.entity_id]?.platform || "";
  const live = g.members.map((i) => states[i]).filter((e) => e && !blank(e.state));
  const session = (e: HassEntity) => SESSION.has(plat(e));
  // Google Cast shows what a native Android TV app is playing but cannot control it: its pause and play are ignored.
  const mirror = (e: HassEntity) => plat(e) === "cast" && e.attributes.app_id === "AndroidNativeApp";
  const hardware = live.filter((e) => !session(e));
  const deviceOff = hardware.length > 0 && hardware.every((e) => e.state === "off" || e.state === "standby");
  // With the device itself off, a session that is not actually playing is a leftover (a phone's Spotify queue, a paused episode).
  const leftover = (e: HassEntity) => deviceOff && session(e) && e.state !== "playing" && e.state !== "buffering";
  // While a real session is playing or freshly paused, it describes the screen better than the mirror does, and it answers to controls.
  // A session paused a while ago with the mirror still playing means another app has taken over.
  const owner = live.some((e) => session(e) && !leftover(e) && (e.state === "playing" || e.state === "buffering" || (e.state === "paused" && Date.now() - Date.parse(e.last_changed) < 20000)));
  const score = (e: HassEntity) => (leftover(e) ? 0 : (RANK[e.state] ?? 0) * 10 + (e.attributes.media_title ? 3 : 0) + (e.attributes.entity_picture ? 1 : 0) - (mirror(e) ? (owner ? 30 : 2) : 0));
  const info = [...live].sort((a, b) => score(b) - score(a))[0];
  const keys = live.find((e) => KEYS.has(plat(e)) && e.state !== "off");
  const transport = info && mirror(info) ? keys || info : info;
  const can = (e: HassEntity | undefined, bit: number) => !!e && ((e.attributes.supported_features ?? 0) & bit) !== 0;
  const skip = can(transport, 16) || can(transport, 32) ? transport : can(keys, 16) || can(keys, 32) ? keys : transport;
  const app = live.map((e) => e.attributes.app_name).find((n) => n && !String(n).includes(".")) as string | undefined;
  const volume = live.find((e) => e.attributes.volume_level != null && e.state !== "off" && !leftover(e)) || live.find((e) => e.attributes.volume_level != null);
  const power = live.find((e) => ((e.attributes.supported_features ?? 0) & 384) !== 0 && e.attributes.device_class && !session(e)) || live.find((e) => ((e.attributes.supported_features ?? 0) & 384) !== 0 && !session(e)) || live.find((e) => ((e.attributes.supported_features ?? 0) & 384) !== 0);
  const source = live.find((e) => e.attributes.source_list?.length);
  return { info, transport, skip, app, volume, power, source, active: !!info && PLAYBACK.includes(info.state), offline: !info };
}
