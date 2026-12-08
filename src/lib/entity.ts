import { useStore } from "./store";
import type { HassEntity } from "./types";

export const domainOf = (id: string) => id.split(".")[0];
export const UNAVAILABLE = new Set(["unavailable", "unknown"]);

export function nameOf(e: HassEntity | undefined, fallback = ""): string {
  if (!e) return fallback;
  return e.attributes.friendly_name || e.entity_id.split(".")[1].replace(/_/g, " ");
}

/** Name with the room or device prefix removed when shown inside that room. */
export function shortName(e: HassEntity, prefix?: string): string {
  const n = nameOf(e);
  if (prefix && n.toLowerCase().startsWith(prefix.toLowerCase() + " ") && n.length > prefix.length + 1) {
    const rest = n.slice(prefix.length + 1);
    return rest.charAt(0).toUpperCase() + rest.slice(1);
  }
  return n;
}

const DOMAIN_ICON: Record<string, string> = {
  alarm_control_panel: "shield-home", automation: "robot", binary_sensor: "checkbox-blank-circle-outline", button: "gesture-tap-button",
  calendar: "calendar", camera: "video", climate: "thermostat", conversation: "forum", counter: "counter", cover: "window-shutter",
  device_tracker: "account", event: "bell-ring-outline", fan: "fan", group: "google-circles-communities", humidifier: "air-humidifier", image: "image",
  input_boolean: "toggle-switch-outline", input_button: "gesture-tap-button", input_datetime: "calendar-clock", input_number: "ray-vertex",
  input_select: "format-list-bulleted", input_text: "form-textbox", lawn_mower: "robot-mower", light: "lightbulb", lock: "lock",
  media_player: "cast", notify: "message", number: "ray-vertex", person: "account", remote: "remote", scene: "palette", schedule: "calendar-clock",
  script: "script-text", select: "format-list-bulleted", sensor: "eye", siren: "bullhorn", sun: "white-balance-sunny", switch: "toggle-switch-variant",
  text: "form-textbox", time: "clock-outline", date: "calendar", datetime: "calendar-clock", timer: "timer-outline", todo: "clipboard-list",
  update: "package-up", vacuum: "robot-vacuum", valve: "pipe-valve", water_heater: "water-boiler", weather: "weather-partly-cloudy", zone: "map-marker-radius",
  stt: "microphone-message", tts: "speaker-message", wake_word: "chat-sleep", assist_satellite: "account-voice",
};
const SENSOR_ICON: Record<string, string> = {
  temperature: "thermometer", humidity: "water-percent", battery: "battery", power: "flash", energy: "lightning-bolt", voltage: "sine-wave",
  current: "current-ac", illuminance: "brightness-5", pressure: "gauge", carbon_dioxide: "molecule-co2", pm25: "air-filter", signal_strength: "wifi",
  timestamp: "clock-outline", duration: "timer-sand", monetary: "cash", distance: "ruler", speed: "speedometer", moisture: "water", gas: "meter-gas",
  water: "water", weight: "weight", data_size: "database", data_rate: "download-network", enum: "format-list-bulleted", aqi: "air-filter",
};
const BINARY_ICON: Record<string, [string, string]> = {
  door: ["door-open", "door-closed"], garage_door: ["garage-open", "garage"], window: ["window-open", "window-closed"], opening: ["square-outline", "square"],
  motion: ["motion-sensor", "motion-sensor-off"], occupancy: ["home-account", "home-outline"], presence: ["home-account", "home-outline"],
  moisture: ["water-alert", "water-off"], smoke: ["smoke-detector-alert", "smoke-detector"], gas: ["alert-circle", "check-circle"], problem: ["alert-circle", "check-circle"],
  connectivity: ["check-network-outline", "close-network-outline"], plug: ["power-plug", "power-plug-off"], lock: ["lock-open", "lock"],
  battery: ["battery-alert", "battery"], battery_charging: ["battery-charging", "battery"], running: ["play-circle", "stop-circle"], update: ["package-up", "package"],
  light: ["brightness-7", "brightness-5"], sound: ["music-note", "music-note-off"], vibration: ["vibrate", "crop-portrait"], power: ["power-plug", "power-plug-off"], safety: ["alert-circle", "check-circle"],
};
const WEATHER_ICON: Record<string, string> = {
  "clear-night": "weather-night", cloudy: "weather-cloudy", exceptional: "alert-circle-outline", fog: "weather-fog", hail: "weather-hail",
  lightning: "weather-lightning", "lightning-rainy": "weather-lightning-rainy", partlycloudy: "weather-partly-cloudy", pouring: "weather-pouring",
  rainy: "weather-rainy", snowy: "weather-snowy", "snowy-rainy": "weather-snowy-rainy", sunny: "weather-sunny", windy: "weather-windy", "windy-variant": "weather-windy-variant",
};
export const weatherIcon = (state: string) => WEATHER_ICON[state] || "weather-cloudy";

/** MDI icon name (without the mdi: prefix) for an entity. */
export function iconOf(e: HassEntity | undefined, override?: string | null): string {
  const clean = (s: string) => s.replace(/^mdi:/, "");
  if (override && override.startsWith("mdi:")) return clean(override);
  if (!e) return "help-circle-outline";
  const reg = useStore.getState().registry[e.entity_id];
  if (reg?.icon?.startsWith("mdi:")) return clean(reg.icon);
  if (typeof e.attributes.icon === "string" && e.attributes.icon.startsWith("mdi:")) return clean(e.attributes.icon);
  const d = domainOf(e.entity_id), dc = e.attributes.device_class, on = isActive(e);
  if (d === "sensor") {
    if (dc === "battery" && !isNaN(+e.state)) { const lvl = Math.round(+e.state / 10) * 10; return lvl >= 100 ? "battery" : lvl <= 0 ? "battery-outline" : `battery-${lvl}`; }
    return SENSOR_ICON[dc] || "eye";
  }
  if (d === "binary_sensor") { const p = BINARY_ICON[dc]; return p ? p[on ? 0 : 1] : on ? "check-circle" : "checkbox-blank-circle-outline"; }
  if (d === "weather") return weatherIcon(e.state);
  if (d === "lock") return e.state === "locked" ? "lock" : "lock-open-variant";
  if (d === "cover") {
    const open = e.state !== "closed";
    if (dc === "garage") return open ? "garage-open" : "garage";
    if (dc === "door" || dc === "gate") return open ? "door-open" : "door-closed";
    if (dc === "blind" || dc === "shade") return open ? "blinds-open" : "blinds";
    if (dc === "curtain") return open ? "curtains" : "curtains-closed";
    return open ? "window-shutter-open" : "window-shutter";
  }
  if (d === "switch") return dc === "outlet" ? "power-socket-us" : on ? "toggle-switch-variant" : "toggle-switch-variant-off";
  if (d === "media_player") return dc === "tv" ? "television" : dc === "speaker" ? "speaker" : dc === "receiver" ? "audio-video" : "cast";
  if (d === "person" || d === "device_tracker") return e.state === "not_home" ? "account-arrow-right" : "account";
  if (d === "sun") return e.state === "above_horizon" ? "white-balance-sunny" : "weather-night";
  if (d === "light") return on ? "lightbulb" : "lightbulb-outline";
  if (d === "input_boolean") return on ? "check-circle-outline" : "close-circle-outline";
  if (d === "button" || d === "input_button") return dc === "restart" ? "restart" : dc === "update" ? "package-up" : "gesture-tap-button";
  if (d === "update") return on ? "package-up" : "package";
  if (d === "climate") return "thermostat";
  return DOMAIN_ICON[d] || "shape-outline";
}

const INACTIVE = new Set(["off", "closed", "locked", "idle", "standby", "paused", "not_home", "disarmed", "docked", "below_horizon", "unavailable", "unknown", "", "none"]);
const STATEFUL = new Set(["light", "switch", "fan", "input_boolean", "cover", "lock", "media_player", "climate", "vacuum", "humidifier", "binary_sensor", "automation", "script", "siren", "valve", "alarm_control_panel", "person", "device_tracker", "timer", "update", "remote", "group", "water_heater", "lawn_mower", "sun", "camera"]);

export function isActive(e: HassEntity | undefined): boolean {
  if (!e) return false;
  const d = domainOf(e.entity_id);
  if (!STATEFUL.has(d)) return false;
  if (d === "camera") return e.state === "recording" || e.state === "streaming";
  if (d === "media_player") return e.state === "playing" || e.state === "buffering" || e.state === "on";
  if (d === "timer") return e.state === "active";
  return !INACTIVE.has(e.state);
}

const BINARY_TEXT: Record<string, [string, string]> = {
  door: ["Open", "Closed"], garage_door: ["Open", "Closed"], window: ["Open", "Closed"], opening: ["Open", "Closed"], lock: ["Unlocked", "Locked"],
  motion: ["Detected", "Clear"], occupancy: ["Detected", "Clear"], presence: ["Home", "Away"], moisture: ["Wet", "Dry"], smoke: ["Detected", "Clear"],
  gas: ["Detected", "Clear"], problem: ["Problem", "OK"], connectivity: ["Connected", "Disconnected"], plug: ["Plugged in", "Unplugged"],
  battery: ["Low", "Normal"], battery_charging: ["Charging", "Not charging"], running: ["Running", "Not running"], update: ["Update available", "Up to date"],
  safety: ["Unsafe", "Safe"], sound: ["Detected", "Clear"], vibration: ["Detected", "Clear"], light: ["Light detected", "No light"], power: ["Power", "No power"],
};

export function relTime(iso: string | number | undefined): string {
  if (!iso) return "";
  const t = typeof iso === "number" ? iso : Date.parse(iso);
  if (isNaN(t)) return String(iso);
  const s = (Date.now() - t) / 1000, a = Math.abs(s), fut = s < 0;
  const f = (n: number, u: string) => (fut ? `in ${n} ${u}${n === 1 ? "" : "s"}` : `${n} ${u}${n === 1 ? "" : "s"} ago`);
  if (a < 45) return fut ? "in a moment" : "just now";
  if (a < 3600) return f(Math.round(a / 60), "minute");
  if (a < 86400) return f(Math.round(a / 3600), "hour");
  if (a < 86400 * 30) return f(Math.round(a / 86400), "day");
  return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export const titleCase = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export function fmtNumber(v: number, e?: HassEntity): string {
  const p = e?.attributes?.display_precision ?? e?.attributes?.suggested_display_precision;
  if (typeof p === "number") return v.toLocaleString(undefined, { minimumFractionDigits: p, maximumFractionDigits: p });
  return v.toLocaleString(undefined, { maximumFractionDigits: Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2 });
}

/** Human-readable state, e.g. "42%", "Locked", "Heating to 68°". */
export function stateText(e: HassEntity | undefined): string {
  if (!e) return "Not found";
  const s = e.state, a = e.attributes, d = domainOf(e.entity_id);
  if (s === "unavailable") return "Unavailable";
  if (s === "unknown" && !["button", "input_button", "scene", "event"].includes(d)) return "Unknown";
  switch (d) {
    case "light": return s === "on" ? (a.brightness != null ? `${Math.round((a.brightness / 255) * 100)}%` : "On") : "Off";
    case "binary_sensor": { const p = BINARY_TEXT[a.device_class]; return p ? p[s === "on" ? 0 : 1] : s === "on" ? "On" : "Off"; }
    case "sensor": {
      if (a.device_class === "timestamp") return relTime(s);
      const n = Number(s);
      if (s !== "" && !isNaN(n) && a.unit_of_measurement !== undefined) return `${fmtNumber(n, e)}${a.unit_of_measurement === "%" || a.unit_of_measurement?.startsWith("°") ? "" : " "}${a.unit_of_measurement}`;
      if (s !== "" && !isNaN(n)) return fmtNumber(n, e);
      return titleCase(s);
    }
    case "climate": {
      const t = a.temperature ?? (a.target_temp_low != null ? `${a.target_temp_low}–${a.target_temp_high}` : null);
      const act = a.hvac_action ? titleCase(a.hvac_action) : titleCase(s);
      return s === "off" ? "Off" : t != null ? `${act} to ${t}°` : act;
    }
    case "cover": return a.current_position != null && s === "open" && a.current_position < 100 ? `Open ${a.current_position}%` : titleCase(s);
    case "media_player": return s === "playing" && a.media_title ? a.media_title : titleCase(s);
    case "fan": return s === "on" && a.percentage != null ? `${a.percentage}%` : titleCase(s);
    case "person": case "device_tracker": return s === "home" ? "Home" : s === "not_home" ? "Away" : titleCase(s);
    case "scene": case "button": case "input_button": case "event": return s === "unknown" ? "Never used" : relTime(s);
    case "weather": return `${titleCase(s.replace("partlycloudy", "partly cloudy").replace(/-/g, " "))}${a.temperature != null ? `, ${Math.round(a.temperature)}°` : ""}`;
    case "number": case "input_number": case "counter": { const n = Number(s); return isNaN(n) ? s : `${fmtNumber(n)}${a.unit_of_measurement ? " " + a.unit_of_measurement : ""}`; }
    case "update": return s === "on" ? `Update to ${a.latest_version ?? "new version"}` : "Up to date";
    case "humidifier": return s === "on" ? (a.humidity != null ? `On, target ${a.humidity}%` : "On") : "Off";
    case "sun": return s === "above_horizon" ? "Above horizon" : "Below horizon";
    case "todo": return `${s} item${s === "1" ? "" : "s"}`;
    case "automation": return s === "on" ? "Enabled" : "Disabled";
    case "text": case "input_text": case "select": case "input_select": case "time": case "date": return s;
    case "image": case "datetime": case "input_datetime": return isNaN(Date.parse(s)) ? s : relTime(s);
    case "timer": return s === "active" ? `Running, ${a.remaining ?? ""} left` : titleCase(s);
    default: return titleCase(s);
  }
}

/** CSS colour for an entity that is on. Lights use their own colour. */
export function activeColor(e: HassEntity | undefined): string {
  if (!e) return "var(--accent)";
  const d = domainOf(e.entity_id), a = e.attributes;
  if (d === "light") {
    if (a.rgb_color && a.color_mode !== "color_temp") {
      const [r, g, b] = a.rgb_color as number[];
      const m = Math.max(r, g, b) || 1, k = 235 / m; // normalise so dim colours stay legible
      return `rgb(${Math.round(r * k)}, ${Math.round(g * k)}, ${Math.round(b * k)})`;
    }
    if (a.color_temp_kelvin) return a.color_temp_kelvin > 4500 ? "#cfe3ff" : a.color_temp_kelvin > 3300 ? "#ffe2ad" : "#ffc46b";
    return "#ffc46b";
  }
  if (d === "climate") return a.hvac_action === "cooling" || e.state === "cool" ? "var(--cool)" : a.hvac_action === "heating" || e.state === "heat" ? "var(--heat)" : "var(--accent)";
  if (d === "lock" || d === "alarm_control_panel") return "var(--warn)";
  if (d === "binary_sensor") return ["problem", "smoke", "gas", "moisture", "safety", "battery"].includes(a.device_class) ? "var(--bad)" : "var(--accent)";
  if (d === "media_player") return "var(--cool)";
  if (d === "person" || d === "device_tracker") return "var(--good)";
  return "var(--accent)";
}

export const TOGGLE_DOMAINS = new Set(["light", "switch", "fan", "input_boolean", "humidifier", "siren", "automation", "group", "remote", "media_player", "water_heater"]);

/** What a tap on a tile does. Returns null when a tap should open the details instead. */
export function tapAction(e: HassEntity): { service: string; domain?: string; label: string; confirm?: boolean } | null {
  const d = domainOf(e.entity_id);
  if (UNAVAILABLE.has(e.state) && !["button", "input_button", "scene", "script"].includes(d)) return null;
  if (d === "media_player") return e.state === "off" || e.state === "standby" ? { service: "turn_on", label: "Turn on" } : ["playing", "paused"].includes(e.state) ? { service: "media_play_pause", label: "Play or pause" } : null;
  if (TOGGLE_DOMAINS.has(d)) return { service: "toggle", domain: d === "group" ? "homeassistant" : undefined, label: "Toggle" };
  if (d === "scene") return { service: "turn_on", label: "Activate" };
  if (d === "script") return { service: e.state === "on" ? "turn_off" : "turn_on", label: "Run" };
  if (d === "button" || d === "input_button") return { service: "press", label: "Press", confirm: /restart|reboot|reset|factory/i.test(nameOf(e)) };
  if (d === "cover") return { service: "toggle", label: "Open or close" };
  if (d === "lock") return { service: e.state === "locked" ? "unlock" : "lock", label: e.state === "locked" ? "Unlock" : "Lock", confirm: e.state === "locked" };
  if (d === "vacuum") return { service: ["cleaning", "returning"].includes(e.state) ? "return_to_base" : "start", label: "Start" };
  if (d === "valve") return { service: "toggle", label: "Open or close" };
  return null;
}

/** Level 0..100 for tiles that fill, plus the service that sets it. */
export function levelOf(e: HassEntity): { value: number; set: (v: number) => [string, string, Record<string, any>] } | null {
  const d = domainOf(e.entity_id), a = e.attributes;
  if (UNAVAILABLE.has(e.state)) return null;
  if (d === "light" && (a.supported_color_modes || []).some((m: string) => m !== "onoff"))
    return { value: e.state === "on" ? Math.round(((a.brightness ?? 255) / 255) * 100) : 0, set: (v) => (v <= 0 ? ["light", "turn_off", {}] : ["light", "turn_on", { brightness_pct: v }]) };
  if (d === "cover" && a.current_position != null) return { value: a.current_position, set: (v) => ["cover", "set_cover_position", { position: v }] };
  if (d === "fan" && a.percentage != null) return { value: e.state === "on" ? a.percentage : 0, set: (v) => (v <= 0 ? ["fan", "turn_off", {}] : ["fan", "set_percentage", { percentage: v }]) };
  if (d === "media_player" && a.volume_level != null && ["playing", "paused", "buffering"].includes(e.state)) return { value: Math.round(a.volume_level * 100), set: (v) => ["media_player", "volume_set", { volume_level: v / 100 }] };
  return null;
}

// ---- grouping ---------------------------------------------------------------
export const GROUPS: { key: string; title: string; domains: string[] }[] = [
  { key: "lights", title: "Lights", domains: ["light"] },
  { key: "climate", title: "Climate", domains: ["climate", "humidifier", "fan", "water_heater"] },
  { key: "media", title: "Media", domains: ["media_player"] },
  { key: "security", title: "Doors, locks and covers", domains: ["lock", "cover", "alarm_control_panel", "valve", "siren"] },
  { key: "cameras", title: "Cameras", domains: ["camera"] },
  { key: "switches", title: "Switches", domains: ["switch", "input_boolean"] },
  { key: "actions", title: "Scenes and actions", domains: ["scene", "script", "button", "input_button", "automation"] },
  { key: "appliances", title: "Appliances", domains: ["vacuum", "lawn_mower"] },
  { key: "sensors", title: "Sensors", domains: ["sensor", "binary_sensor", "weather", "sun"] },
  { key: "people", title: "People", domains: ["person", "device_tracker"] },
  { key: "inputs", title: "Settings and values", domains: ["number", "input_number", "select", "input_select", "text", "input_text", "time", "date", "datetime", "input_datetime", "timer", "counter"] },
  { key: "other", title: "Other", domains: [] },
];
const DOMAIN_GROUP: Record<string, string> = Object.fromEntries(GROUPS.flatMap((g) => g.domains.map((d) => [d, g.key])));
export const groupOf = (id: string) => DOMAIN_GROUP[domainOf(id)] || "other";
export const NO_UI_DOMAINS = new Set(["zone", "stt", "tts", "wake_word", "conversation", "notify", "ai_task", "assist_satellite", "persistent_notification"]);

export function areaOfEntity(id: string): string | null {
  const { registry, devices } = useStore.getState();
  const r = registry[id];
  if (!r) return null;
  return r.area_id || (r.device_id ? devices[r.device_id]?.area_id ?? null : null);
}

/** Entities that belong on a dashboard: not hidden, not disabled, not diagnostic or config (unless asked). */
export function isPrimary(id: string, advanced = false): boolean {
  const { registry, prefs } = useStore.getState();
  if (NO_UI_DOMAINS.has(domainOf(id))) return false;
  if (prefs.hidden.includes(id)) return false;
  const r = registry[id];
  if (!r) return true;
  if (r.hidden_by || r.disabled_by) return false;
  if (r.entity_category && !advanced) return false;
  return true;
}
