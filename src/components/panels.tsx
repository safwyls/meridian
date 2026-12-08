import clsx from "clsx";
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { act, call, url } from "../lib/ha";
import { activeColor, domainOf, iconOf, isActive, nameOf, relTime, stateText, titleCase, UNAVAILABLE } from "../lib/entity";
import { useBins } from "../lib/bins";
import { isOffline, labelIn, mediaRoles, pickReadings, shortIn, splitEntities, useUnits, type MediaGroup, type Unit } from "../lib/devices";
import { useEntity, useStore } from "../lib/store";
import { Forecast } from "./controls";
import { EntityRow } from "./Row";
import { CameraTile, runTap, Tile } from "./Tile";
import { Icon, Select, Sheet, Slider, Switch, useHeld } from "./ui";

const open = (id: string) => useStore.getState().openMoreInfo(id);
const openDevice = (key: string) => useStore.getState().openDevice(key);

export function Panel({ title, icon, meta, action, children, className, flush }: { title?: ReactNode; icon?: string; meta?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={clsx("card mb-4 break-inside-avoid overflow-hidden", className)}>
      {(title || action) && (
        <header className="flex min-h-[46px] items-center gap-2 px-4 pt-2.5">
          {icon && <Icon name={icon} className="text-[18px] text-muted" />}
          <h2 className="display min-w-0 truncate text-[16.5px] font-semibold">{title}</h2>
          {meta && <span className="num truncate text-[13px] text-muted">{meta}</span>}
          <span className="ml-auto flex flex-none items-center gap-1.5">{action}</span>
        </header>
      )}
      <div className={flush ? "" : "px-4 pb-4 pt-1.5"}>{children}</div>
    </section>
  );
}
export interface Item { key: string; node: ReactNode; h: number; pin?: number }
/** Balanced columns: each panel goes to the shortest column, so nothing strands below a tall neighbour. */
export function Columns({ items, wideFirst }: { items: Item[]; wideFirst?: boolean }) {
  // Column count follows the space this grid actually has, not the window: the side rail changes width.
  const ref = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(() => (window.innerWidth >= 1024 ? 3 : window.innerWidth >= 640 ? 2 : 1));
  useLayoutEffect(() => {
    const el = ref.current?.parentElement; if (!el) return;
    const measure = () => setRoom(Math.max(1, Math.min(3, Math.floor((el.clientWidth + 16) / 300))));
    measure();
    const ro = new ResizeObserver(measure); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const n = Math.max(1, Math.min(room, items.length));
  const cols: Item[][] = Array.from({ length: n }, () => []), heights = new Array(n).fill(0);
  for (const it of items) {
    let c = it.pin != null && it.pin < n ? it.pin : heights.indexOf(Math.min(...heights));
    if (it.pin != null && it.pin >= n) c = heights.indexOf(Math.min(...heights));
    cols[c].push(it); heights[c] += it.h + 16;
  }
  return (
    <div ref={ref} className="grid items-start gap-4" style={{ gridTemplateColumns: wideFirst && n > 2 ? `1.3fr ${"1fr ".repeat(n - 1)}` : `repeat(${n}, minmax(0, 1fr))`, maxWidth: n < room ? n * 640 : undefined }}>
      {cols.map((col, i) => <div key={i} className="min-w-0">{col.map((it) => <div key={it.key}>{it.node}</div>)}</div>)}
    </div>
  );
}

const MoreBtn = ({ onClick, label }: { onClick: () => void; label: string }) => <button type="button" className="btn btn-ghost btn-icon h-8 w-8 text-muted" aria-label={label} title={label} onClick={onClick}><Icon name="dots-horizontal" /></button>;
const Stat = ({ label, value, unit, tone }: { label: string; value: ReactNode; unit?: string; tone?: string }) => (
  <div className="min-w-0 rounded-xl bg-raised px-3 py-2"><p className="truncate text-[12.5px] text-muted">{label}</p><p className="num display truncate text-[17px] font-semibold leading-tight" style={tone ? { color: tone } : undefined}>{value}{unit && <span className="ml-0.5 font-sans text-[12.5px] font-medium text-muted">{unit}</span>}</p></div>
);
/** A sensor as a small labelled value. */
export function Reading({ id, label }: { id: string; label?: string }) {
  const e = useEntity(id);
  if (!e) return null;
  const n = Number(e.state), numeric = e.state !== "" && !isNaN(n) && e.attributes.unit_of_measurement !== undefined;
  const alert = domainOf(id) === "binary_sensor" && isActive(e) && ["problem", "moisture", "smoke", "gas", "safety", "battery"].includes(e.attributes.device_class);
  return <button type="button" className="min-w-0 text-left" onClick={() => open(id)}><Stat label={label || nameOf(e)} value={numeric ? stateText(e).replace(/\s?[^\d.,\-–]+$/, "") : stateText(e)} unit={numeric ? e.attributes.unit_of_measurement : undefined} tone={alert ? "var(--bad)" : undefined} /></button>;
}

// ------------------------------------------------------------------ lights
export function LightsPanel({ units, title = "Lights", prefix }: { units: Unit[]; title?: string; prefix?: string }) {
  const states = useStore((s) => s.states);
  const lights = units.filter((u) => u.kind === "light" && u.primary && !isOffline(u, states));
  if (!lights.length) return null;
  const groups = lights.filter((u) => u.members), singles = lights.filter((u) => !u.members);
  const ids = singles.map((u) => u.primary!), on = ids.filter((i) => states[i]?.state === "on").length;
  const all = ids.length ? ids : groups.map((g) => g.primary!);
  return (
    <Panel title={title} icon="lightbulb-group-outline" meta={ids.length ? (on ? `${on} of ${ids.length} on` : "All off") : undefined}
      action={<button type="button" className="btn h-8 text-[13.5px]" onClick={() => call("light", on || groups.some((g) => states[g.primary!]?.state === "on") ? "turn_off" : "turn_on", {}, { entity_id: all }).catch(() => {})}>{on || groups.some((g) => states[g.primary!]?.state === "on") ? "All off" : "All on"}</button>}>
      <div className="grid gap-2">
        {groups.map((g) => <Tile key={g.key} id={g.primary!} name={`${g.name}, all ${g.members!.length}`} icon="lightbulb-group" />)}
        <div className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]">{singles.map((u) => <Tile key={u.key} id={u.primary!} name={shortIn(u.name, prefix)} />)}</div>
      </div>
    </Panel>
  );
}

// ------------------------------------------------------------------ media
function Art({ src, speaker, className }: { src?: string; speaker?: boolean; className?: string }) {
  const [bad, setBad] = useState<string | null>(null);
  return src && bad !== src ? <img src={src} alt="" className={clsx("object-cover", className)} onError={() => setBad(src)} /> : <span className={clsx("grid place-items-center bg-raised text-faint", className)}><Icon name={speaker ? "speaker" : "television-play"} className="text-[30px]" /></span>;
}
export function MediaCard({ group }: { group: MediaGroup }) {
  const states = useStore((s) => s.states);
  const { info, transport, skip, app: appName, volume, power, source, offline } = mediaRoles(group, states);
  if (offline || !info) return <p className="rounded-xl bg-raised px-3 py-3 text-[14px] text-muted">{group.name} is not responding.</p>;
  const a = info.attributes, playing = info.state === "playing", idle = !["playing", "paused", "buffering"].includes(info.state);
  const off = info.state === "off" || info.state === "standby";
  const sub = [a.media_series_title, a.media_season != null && a.media_episode != null ? `S${a.media_season} E${a.media_episode}` : null, a.media_artist, a.media_album_name].filter(Boolean).join(", ");
  const app = idle ? undefined : appName, ctl = transport || info, jump = skip || ctl;
  const has = (bit: number) => ((jump.attributes.supported_features ?? 0) & bit) !== 0;
  const pct = a.media_duration && a.media_position != null ? Math.min(100, ((a.media_position + (playing && a.media_position_updated_at ? (Date.now() - Date.parse(a.media_position_updated_at)) / 1000 : 0)) / a.media_duration) * 100) : null;
  return (
    <div>
      <div className="flex items-center gap-3.5">
        <button type="button" onClick={() => open(info.entity_id)} aria-label={`Details for ${group.name}`} className="flex-none"><Art src={url(a.entity_picture)} speaker={a.device_class === "speaker"} className="h-[76px] w-[76px] rounded-xl" /></button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12.5px] font-semibold" style={{ color: idle ? "var(--muted)" : "var(--cool)" }}>{playing ? "Playing" : titleCase(info.state)}{app ? ` on ${app}` : ""}</p>
          <p className="display line-clamp-2 text-[17px] font-semibold leading-tight">{a.media_title || (idle ? "Nothing playing" : group.name)}</p>
          {sub && <p className="truncate text-[13px] text-muted">{sub}</p>}
        </div>
      </div>
      {pct != null && <div className="mt-3 h-1 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-cool" style={{ width: `${pct}%` }} /></div>}
      <div className="mt-3 flex items-center gap-2">
        {!idle && <>
          <button type="button" className="btn btn-icon rounded-full" aria-label="Previous" disabled={!has(16)} onClick={() => act(jump.entity_id, "media_previous_track")}><Icon name="skip-previous" /></button>
          <button type="button" className="btn btn-primary btn-icon h-10 w-10 rounded-full text-[22px]" aria-label={playing ? "Pause" : "Play"} onClick={() => act(ctl.entity_id, "media_play_pause")}><Icon name={playing ? "pause" : "play"} /></button>
          <button type="button" className="btn btn-icon rounded-full" aria-label="Next" disabled={!has(32)} onClick={() => act(jump.entity_id, "media_next_track")}><Icon name="skip-next" /></button>
        </>}
        {volume && volume.attributes.volume_level != null ? <>
          <button type="button" className="btn btn-ghost btn-icon" aria-label={volume.attributes.is_volume_muted ? "Unmute" : "Mute"} onClick={() => act(volume.entity_id, "volume_mute", { is_volume_muted: !volume.attributes.is_volume_muted })}><Icon name={volume.attributes.is_volume_muted ? "volume-off" : "volume-high"} /></button>
          <div className="min-w-[44px] flex-1"><Slider label="Volume" value={Math.round(volume.attributes.volume_level * 100)} color="var(--cool)" onCommit={(v) => act(volume.entity_id, "volume_set", { volume_level: v / 100 })} /></div>
        </> : <span className="flex-1" />}
        {source && <Select label="Source" value={source.attributes.source} options={source.attributes.source_list} onChange={(v) => act(source.entity_id, "select_source", { source: v })} className="h-9 max-w-[130px] text-[13.5px]" />}
        {power && <button type="button" className="btn btn-icon rounded-full" aria-label={off ? "Turn on" : "Turn off"} title={off ? "Turn on" : "Turn off"} onClick={() => act(power.entity_id, power.state === "off" || power.state === "standby" ? "turn_on" : "turn_off")}><Icon name="power" /></button>}
      </div>
    </div>
  );
}
/** All players for a room or the house in one panel: the active one is shown, the rest are a tap away. */
export function MediaPanel({ groups, title = "Media" }: { groups: MediaGroup[]; title?: string }) {
  const states = useStore((s) => s.states);
  const live = groups.map((g) => ({ g, r: mediaRoles(g, states) })).filter((x) => !x.r.offline);
  const [picked, setPicked] = useState<string | null>(null);
  if (!live.length) return null;
  const rank = (st?: string) => (st === "playing" ? 4 : st === "buffering" ? 3 : st === "paused" ? 2 : st === "on" ? 1 : 0);
  const order = [...live].sort((a, b) => rank(b.r.info?.state) - rank(a.r.info?.state));
  const cur = order.find((x) => x.g.key === picked) || order[0];
  const playing = live.filter((x) => x.r.info?.state === "playing").length;
  return (
    <Panel title={title} icon="play-circle-outline" meta={playing ? `${playing} playing` : "Nothing playing"}>
      {order.length > 1 && <div className="-mx-1 mb-3 flex gap-1.5 no-bar overflow-x-auto px-1 pb-0.5">{order.map(({ g, r }) => (
        <button key={g.key} type="button" className="chip" data-on={g.key === cur.g.key} onClick={() => setPicked(g.key)}>{r.active && <span className={clsx("h-1.5 w-1.5 rounded-full", g.key === cur.g.key ? "bg-bg" : "bg-cool")} />}{g.name}</button>))}</div>}
      {order.length === 1 && <p className="mb-2 text-[13px] text-muted">{cur.g.name}</p>}
      <MediaCard group={cur.g} />
    </Panel>
  );
}

// ------------------------------------------------------------------ climate
export function ClimatePanel({ unit, extra }: { unit: Unit; extra?: ReactNode }) {
  const e = useEntity(unit.primary);
  const states = useStore((s) => s.states);
  const [target, hold] = useHeld<number>(e?.attributes.temperature ?? 0, 6000);
  if (!e) return null;
  const a = e.attributes, id = e.entity_id, off = e.state === "off", step = a.target_temp_step || 1, c = activeColor(e);
  const set = (v: number) => { const t = Math.max(a.min_temp ?? -99, Math.min(a.max_temp ?? 999, +v.toFixed(1))); hold(t); act(id, "set_temperature", { temperature: t }); };
  const outdoor = unit.entities.filter((i) => /outdoor/.test(i) && !UNAVAILABLE.has(states[i]?.state)).sort((x, y) => Number(/humid/.test(x)) - Number(/humid/.test(y)));
  const action = a.hvac_action && a.hvac_action !== "idle" && a.hvac_action !== "off" ? titleCase(a.hvac_action) : off ? "Off" : `${titleCase(e.state)}, idle`;
  return (
    <Panel title={unit.name} icon="thermostat" meta={action} action={<MoreBtn label="Thermostat details" onClick={() => open(id)} />}>
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl bg-raised px-3 py-3">
        <div className="flex flex-none items-center gap-1.5">
          <button type="button" className="btn btn-icon h-10 w-10 rounded-full bg-surface text-[22px]" aria-label="Lower" disabled={off || a.temperature == null} onClick={() => set(target - step)}><Icon name="minus" /></button>
          <p className="num display w-[70px] text-center text-[36px] font-semibold leading-none" style={{ color: off ? "var(--muted)" : c }}>{off || a.temperature == null ? "–" : target}<span className="text-[20px]">°</span></p>
          <button type="button" className="btn btn-icon h-10 w-10 rounded-full bg-surface text-[22px]" aria-label="Raise" disabled={off || a.temperature == null} onClick={() => set(target + step)}><Icon name="plus" /></button>
        </div>
        <dl className="num min-w-[130px] flex-1 text-[13.5px] leading-relaxed">
          {a.current_temperature != null && <div className="flex justify-between gap-2"><dt className="text-muted">Inside</dt><dd className="whitespace-nowrap font-semibold">{a.current_temperature}°{a.current_humidity != null ? `, ${a.current_humidity}%` : ""}</dd></div>}
          {outdoor.length > 0 && <div className="flex justify-between gap-2"><dt className="text-muted">Outside</dt><dd className="whitespace-nowrap font-semibold">{outdoor.slice(0, 2).map((i) => stateText(states[i]).replace(/°[CF]/, "°")).join(", ")}</dd></div>}
          {a.preset_mode && !/^(none|nohold)$/i.test(a.preset_mode) && <div className="flex justify-between gap-2"><dt className="text-muted">Preset</dt><dd className="truncate font-semibold">{String(a.preset_mode).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()).replace(/ (\w)/g, (_m, c) => " " + c.toLowerCase())}</dd></div>}
        </dl>
      </div>
      {a.hvac_modes?.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{(a.hvac_modes as string[]).map((m) => <button key={m} type="button" className="chip" data-on={m === e.state} onClick={() => act(id, "set_hvac_mode", { hvac_mode: m })}>{titleCase(m)}</button>)}</div>}
      {extra}
    </Panel>
  );
}

export function WeatherPanel({ id, days = 5, compact }: { id: string; days?: number; compact?: boolean }) {
  const e = useEntity(id);
  if (!e) return null;
  const a = e.attributes;
  return (
    <Panel flush className="!mb-0">
      <button type="button" className="flex w-full items-center gap-3 px-4 pt-3.5 text-left" onClick={() => open(id)}>
        <Icon name={iconOf(e)} className="text-[40px] text-cool" />
        <span className="min-w-0 flex-1"><span className="display block truncate text-[17px] font-semibold leading-tight">{stateText(e).split(",")[0]}</span><span className="block truncate text-[13px] text-muted">{[a.humidity != null && `${a.humidity}% humidity`, a.wind_speed != null && `wind ${Math.round(a.wind_speed)} ${a.wind_speed_unit || ""}`].filter(Boolean).join(", ")}</span></span>
        <span className="num display text-[36px] font-semibold leading-none">{a.temperature != null ? Math.round(a.temperature) : "–"}°</span>
      </button>
      <div className={compact ? "px-2 pb-2 pt-1 [@media(max-height:720px)]:hidden" : "px-2 pb-2 pt-1"}><Forecast id={id} days={days} /></div>
      {compact && <div className="hidden h-3 [@media(max-height:720px)]:block" />}
    </Panel>
  );
}

// ------------------------------------------------------------------ 3D printers
const STATUS_TEXT: Record<string, string> = { running: "Printing", finish: "Finished", idle: "Idle", pause: "Paused", prepare: "Preparing", failed: "Failed", offline: "Offline", slicing: "Slicing", init: "Starting" };
const hours = (h: number) => (h <= 0 ? "" : h < 1 ? `${Math.round(h * 60)} min` : `${Math.floor(h)} h ${Math.round((h % 1) * 60)} min`);
export function usePrinter(u: Unit) {
  const s = useStore((st) => st.states), p = u.parts || {};
  const get = (k: string) => (p[k] ? s[p[k]] : undefined);
  const status = get("status")?.state || "offline", progress = Number(get("progress")?.state) || 0, running = ["running", "prepare", "pause", "slicing"].includes(status);
  const problem = get("error")?.state === "on" || get("hms")?.state === "on" || status === "failed";
  return { get, status, progress, running, problem, label: STATUS_TEXT[status] || titleCase(status), remaining: hours(Number(get("remaining")?.state) || 0), task: get("task")?.state && !UNAVAILABLE.has(get("task")!.state) ? get("task")!.state : "" };
}
function TrayDots({ unit }: { unit: Unit }) {
  const states = useStore((s) => s.states);
  const trays = unit.entities.filter((i) => /_tray_\d+$|external_spool$/.test(i)).map((i) => states[i]).filter(Boolean);
  if (!trays.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">{trays.map((t) => {
      const empty = t.attributes.empty || /^empty$/i.test(t.state) || UNAVAILABLE.has(t.state), col = String(t.attributes.color || ""), clear = /00$/.test(col) && col.length === 9;
      return (
        <button key={t.entity_id} type="button" onClick={() => open(t.entity_id)} title={empty ? "Empty" : t.state} className={clsx("flex min-w-0 items-center gap-1.5 rounded-full border py-1 pl-1 pr-2.5 text-[12.5px]", t.attributes.active ? "border-accent" : "border-line")}>
          <span className="h-4 w-4 flex-none rounded-full border border-line" style={{ background: empty ? "transparent" : clear ? "repeating-linear-gradient(45deg, var(--raised) 0 3px, var(--line) 3px 6px)" : col.slice(0, 7) || "var(--muted)" }} />
          <span className={clsx("max-w-[110px] truncate", empty && "text-faint")}>{empty ? "Empty" : t.state.replace(/^Bambu /, "")}</span>
        </button>);
    })}</div>
  );
}
export function PrinterCard({ unit, units }: { unit: Unit; units: Unit[] }) {
  const { get, progress, running, problem, label, remaining, task } = usePrinter(unit);
  const [view, setView] = useState<"cover" | "camera">("cover");
  const p = unit.parts || {}, ams = units.filter((u) => unit.linked?.includes(u.key));
  const light = get("light"), tone = problem ? "var(--bad)" : running ? "var(--accent)" : "var(--good)";
  const amsHum = ams.flatMap((a) => a.entities).find((i) => /ams_humidity$/.test(i));
  return (
    <Panel title={unit.name} icon="printer-3d-nozzle" meta={<span style={{ color: tone }}>{label}{problem ? ", needs attention" : ""}</span>}
      action={<>{light && <button type="button" className="btn btn-icon h-8 w-8" aria-label="Chamber light" title="Chamber light" onClick={() => act(light.entity_id, "toggle")}><Icon name={light.state === "on" ? "lightbulb-on" : "lightbulb-outline"} style={light.state === "on" ? { color: "#ffc46b" } : undefined} /></button>}<MoreBtn label={`Everything on ${unit.name}`} onClick={() => openDevice(unit.key)} /></>}>
      <div className="flex gap-3.5">
        <div className="w-[128px] flex-none">
          {view === "camera" && p.camera ? <CameraTile id={p.camera} name=" " className="!aspect-square !rounded-xl" /> : p.cover ? <CameraTile id={p.cover} name=" " className="!aspect-square !rounded-xl" /> : null}
        </div>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 break-all text-[14px] font-semibold leading-snug">{task || "No job"}</p>
          <div className="mt-2 flex items-baseline justify-between"><span className="num display text-[34px] font-semibold leading-none">{Math.round(progress)}<span className="text-[16px] text-muted">%</span></span><span className="num text-[13px] text-muted">{running ? (remaining ? `${remaining} left` : "") : get("end") && !UNAVAILABLE.has(get("end")!.state) ? `done ${relTime(get("end")!.state)}` : ""}</span></div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full transition-[width]" style={{ width: `${progress}%`, background: tone }} /></div>
          {p.camera && p.cover && <div className="mt-2.5 flex gap-1">{(["cover", "camera"] as const).map((v) => <button key={v} type="button" className="chip h-7 px-2.5 text-[12.5px]" data-on={view === v} onClick={() => setView(v)}>{v === "cover" ? "Model" : "Camera"}</button>)}</div>}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        <Stat label="Layer" value={`${get("layer")?.state ?? "–"}`} unit={get("layers") ? `of ${get("layers")!.state}` : undefined} />
        {p.nozzle && <Reading id={p.nozzle} label="Nozzle" />}
        {p.bed && <Reading id={p.bed} label="Bed" />}
      </div>
      {ams.length > 0 && <div className="mt-3 border-t border-line pt-3"><div className="mb-1.5 flex items-center justify-between text-[12.5px] text-muted"><span>Filament</span>{amsHum && <button type="button" onClick={() => open(amsHum)} className="num hover:text-ink">AMS humidity {stateText(useStore.getState().states[amsHum])}</button>}</div>{ams.map((a) => <TrayDots key={a.key} unit={a} />)}</div>}
    </Panel>
  );
}
/** One line per printer, for Home. */
export function PrinterLine({ unit }: { unit: Unit }) {
  const { progress, running, problem, label, remaining, task } = usePrinter(unit);
  const tone = problem ? "var(--bad)" : running ? "var(--accent)" : "var(--good)";
  return (
    <a href={`#/room/${unit.areaId}`} className="block rounded-xl px-1 py-1.5 hover:bg-raised/60">
      <div className="flex items-baseline gap-2"><span className="text-[14.5px] font-semibold">{unit.name}</span><span className="min-w-0 flex-1 truncate text-[13px] text-muted">{running && task ? task : ""}</span><span className="num flex-none text-[13px]" style={{ color: tone }}>{running ? `${Math.round(progress)}%${remaining ? `, ${remaining}` : ""}` : label}</span></div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full" style={{ width: `${running ? progress : problem ? 100 : 0}%`, background: tone }} /></div>
    </a>
  );
}

// ------------------------------------------------------------------ EV charger
export function useCharger(u: Unit) {
  const s = useStore((st) => st.states), p = u.parts || {};
  const get = (k: string) => (p[k] ? s[p[k]] : undefined);
  const status = get("status")?.state || "", charging = /charging/i.test(status) && !/not/i.test(status), plugged = charging || /plugged in/i.test(get("cable")?.state || "");
  return { get, status, charging, plugged };
}
export function ChargerCard({ unit, title }: { unit: Unit; title?: string }) {
  const { get, status, charging, plugged } = useCharger(unit);
  const p = unit.parts || {}, secs = Number(get("time")?.state) || 0;
  const tone = charging ? "var(--good)" : "var(--muted)";
  return (
    <Panel title={title || "Car charger"} icon="ev-station" meta={<span style={{ color: tone }}>{UNAVAILABLE.has(status) ? "Offline" : status}{!charging && plugged ? ", plugged in" : ""}</span>} action={<MoreBtn label="Everything on the charger" onClick={() => openDevice(unit.key)} />}>
      <button type="button" className="flex w-full items-baseline gap-2 text-left" onClick={() => p.power && open(p.power)}>
        <span className="num display text-[40px] font-semibold leading-none" style={{ color: charging ? "var(--good)" : "var(--muted)" }}>{charging ? Number(get("power")?.state || 0).toFixed(1) : "0"}</span><span className="text-[15px] text-muted">kW</span>
        <span className="ml-auto text-[13px] text-muted">{charging && secs ? `for ${hours(secs / 3600)}` : "Not drawing power"}</span>
      </button>
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        {p.energy && <Reading id={p.energy} label="Energy" />}
        {p.miles && <Reading id={p.miles} label="Range added" />}
        {p.cost && <Stat label="Cost" value={`$${Number(get("cost")?.state || 0).toFixed(2)}`} />}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {charging ? p.stop && <button type="button" className="btn" onClick={() => runTap(get("stop")!)}><Icon name="stop" />Stop charging</button> : p.start && <button type="button" className="btn btn-primary" disabled={!plugged} onClick={() => runTap(get("start")!)}><Icon name="play" />Start charging</button>}
        {p.limit && get("limit") && <label className="ml-auto flex items-center gap-2 text-[13px] text-muted">Limit<Select label="Amperage limit" value={get("limit")!.state} options={(get("limit")!.attributes.options || []).map((o: string) => ({ value: o, label: `${o} A` }))} onChange={(v) => act(p.limit, "select_option", { option: v })} className="h-9 text-[13.5px]" /></label>}
      </div>
    </Panel>
  );
}

// ------------------------------------------------------------------ generic devices
function PrimaryControl({ id }: { id: string }) {
  const e = useEntity(id);
  if (!e) return null;
  const d = domainOf(id);
  if (["switch", "humidifier", "fan", "light"].includes(d)) return <Switch checked={e.state === "on"} label={nameOf(e)} disabled={UNAVAILABLE.has(e.state)} onChange={(v) => act(id, v ? "turn_on" : "turn_off")} />;
  if (d === "vacuum") return <button type="button" className="btn h-8 text-[13.5px]" onClick={() => runTap(e)}>{["cleaning", "returning"].includes(e.state) ? "Dock" : "Start"}</button>;
  if (d === "lock" || d === "cover") return <button type="button" className="btn h-8 text-[13.5px]" onClick={() => runTap(e)}>{d === "lock" ? (e.state === "locked" ? "Unlock" : "Lock") : e.state === "closed" ? "Open" : "Close"}</button>;
  return null;
}
/** Any other device: its main control, the readings that matter, its buttons, and a way into the rest. */
export function DeviceCard({ unit }: { unit: Unit }) {
  const states = useStore((s) => s.states);
  const primary = unit.primary ? states[unit.primary] : undefined;
  const readings = pickReadings(unit, states, 4), split = splitEntities(unit, states);
  const live = (i: string) => !UNAVAILABLE.has(states[i]?.state) || ["button", "input_button"].includes(domainOf(i));
  const buttons = split.controls.filter((i) => ["button", "input_button"].includes(domainOf(i)) && live(i)).slice(0, 3);
  const toggles = split.controls.filter((i) => ["switch", "select", "input_boolean"].includes(domainOf(i)) && live(i)).slice(0, 3);
  const rest = unit.entities.length - (primary ? 1 : 0) - readings.length - buttons.length - toggles.length;
  const tone = primary && ["error", "problem"].includes(primary.state) ? "var(--bad)" : undefined;
  return (
    <Panel title={unit.name} icon={primary ? iconOf(primary) : unit.kind === "sensor" ? "eye-outline" : "devices"} meta={primary ? <span style={tone ? { color: tone } : undefined}>{stateText(primary)}</span> : undefined}
      action={<>{unit.primary && <PrimaryControl id={unit.primary} />}<MoreBtn label={`Everything on ${unit.name}`} onClick={() => openDevice(unit.key)} /></>}>
      {readings.length > 0 && <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.min(readings.length, 2)}, minmax(0, 1fr))` }}>{readings.map((i) => <Reading key={i} id={i} label={labelIn(unit, i)} />)}</div>}
      {toggles.length > 0 && <div className={readings.length ? "mt-2" : ""}>{toggles.map((i) => <EntityRow key={i} id={i} name={labelIn(unit, i)} />)}</div>}
      {buttons.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{buttons.map((i) => <button key={i} type="button" className="btn h-8 text-[13.5px]" onClick={() => runTap(states[i])}>{labelIn(unit, i)}</button>)}</div>}
      {!readings.length && !toggles.length && !buttons.length && <p className="text-[13.5px] text-muted">{primary ? `Since ${relTime(primary.last_changed)}` : "No readings right now."}</p>}
      {rest > 0 && <button type="button" className="mt-2.5 text-[13px] font-semibold text-muted hover:text-ink" onClick={() => openDevice(unit.key)}>{rest} more on this device</button>}
    </Panel>
  );
}
/** Small sensor-only devices share one panel instead of taking a card each. */
export function SensorsPanel({ units }: { units: Unit[] }) {
  const states = useStore((s) => s.states);
  const rows = units.map((u) => ({ u, r: pickReadings(u, states, 2) })).filter((x) => x.r.length);
  if (!rows.length) return null;
  return (
    <Panel title="Sensors" icon="eye-outline">
      <div className="divide-y divide-line">{rows.map(({ u, r }) => (
        <div key={u.key} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
          <button type="button" className="min-w-0 flex-1 truncate text-left text-[14.5px] hover:text-accent" onClick={() => (u.deviceId ? openDevice(u.key) : open(u.entities[0]))}>{u.name}</button>
          {r.map((i) => <button key={i} type="button" className="num flex-none text-right" title={labelIn(u, i)} onClick={() => open(i)}><span className="block text-[14.5px] font-semibold leading-tight">{stateText(states[i])}</span><span className="block max-w-[92px] truncate text-[11.5px] text-faint">{labelIn(u, i)}</span></button>)}
        </div>))}</div>
    </Panel>
  );
}
export function SwitchesPanel({ units, prefix }: { units: Unit[]; prefix?: string }) {
  if (!units.length) return null;
  return <Panel title="Switches and plugs" icon="power-socket-us"><div className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]">{units.map((u) => <Tile key={u.key} id={u.primary!} name={shortIn(u.name, prefix)} />)}</div></Panel>;
}
export function CamerasPanel({ units, title = "Cameras", cols }: { units: Unit[]; title?: string; cols?: number }) {
  const states = useStore((s) => s.states);
  const cams = units.filter((u) => u.kind === "camera" && u.primary && !isOffline(u, states));
  if (!cams.length) return null;
  return <Panel title={title} icon="cctv" meta={cams.length > 1 ? `${cams.length}` : undefined}><div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cols ?? (cams.length > 1 ? 2 : 1)}, minmax(0, 1fr))` }}>{cams.map((u) => <CameraTile key={u.key} id={u.primary!} name={u.name.replace(/ camera$/i, "")} className="!rounded-xl" />)}</div></Panel>;
}
export function OfflinePanel({ units }: { units: Unit[] }) {
  if (!units.length) return null;
  return (
    <Panel title="Not responding" icon="lan-disconnect" meta={`${units.length} device${units.length === 1 ? "" : "s"}`}>
      <div className="flex flex-wrap gap-1.5">{units.map((u) => <button key={u.key} type="button" className="chip" onClick={() => (u.deviceId ? openDevice(u.key) : open(u.entities[0]))}>{u.name}</button>)}</div>
    </Panel>
  );
}

// ------------------------------------------------------------------ device sheet
export function DeviceSheet() {
  const key = useStore((s) => s.deviceSheet);
  const { units } = useUnits();
  const states = useStore((s) => s.states), hassUrl = useStore((s) => s.hassUrl), demo = useStore((s) => s.demo), devices = useStore((s) => s.devices);
  const unit = units.find((u) => u.key === key);
  const close = () => useStore.getState().openDevice(null);
  if (!key || !unit) return null;
  const split = splitEntities(unit, states), dev = unit.deviceId ? devices[unit.deviceId] : undefined;
  const groups: [string, string[]][] = [["Controls", [...(unit.primary ? [unit.primary] : []), ...split.controls]], ["Sensors", split.sensors], ["Settings", split.config], ["Light segments", split.segments], ["Diagnostics", split.diagnostic]];
  const linked = units.filter((u) => unit.linked?.includes(u.key));
  return (
    <Sheet open onClose={close} title={unit.name} wide>
      <div className="p-5">
        <div className="mb-4 flex items-start gap-3">
          <div className="min-w-0 flex-1"><p className="display text-[21px] font-semibold leading-tight">{unit.name}</p><p className="text-[13.5px] text-muted">{[dev?.manufacturer, dev?.model].filter(Boolean).join(" ") || "Device"}, {unit.entities.length} entities{isOffline(unit, states) ? ", not responding" : ""}</p></div>
          {!demo && unit.deviceId && <a className="btn h-8 text-[13.5px]" href={`${hassUrl}/config/devices/device/${unit.deviceId}`} target="_blank" rel="noreferrer">Open in Home Assistant<Icon name="open-in-new" /></a>}
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Close" onClick={close}><Icon name="close" /></button>
        </div>
        <div className="gap-x-8 sm:columns-2">
          {groups.filter(([, ids]) => ids.length).map(([title, ids]) => (
            <div key={title} className="mb-4 break-inside-avoid"><p className="mb-0.5 text-[13px] font-semibold text-muted">{title}<span className="num ml-1.5 font-normal text-faint">{ids.length}</span></p>{ids.map((i) => <EntityRow key={i} id={i} name={i === unit.primary ? unit.name : labelIn(unit, i)} />)}</div>))}
          {linked.map((l) => <div key={l.key} className="mb-4 break-inside-avoid"><p className="mb-0.5 text-[13px] font-semibold text-muted">{l.name}</p>{l.entities.map((i) => <EntityRow key={i} id={i} name={labelIn(l, i)} />)}</div>)}
        </div>
      </div>
    </Sheet>
  );
}
export type { CSSProperties };

/** When each bin is next collected. The soonest stands out the evening before and on the day. */
export function BinsPanel() {
  const { pickups, reminder } = useBins();
  if (!pickups.length) return null;
  return (
    <Panel title="Collection" icon="trash-can-outline" meta={reminder ? (reminder.today ? "Today" : "Out tonight") : undefined} action={<a className="btn btn-ghost btn-icon" href="#/settings" aria-label="Edit collection days"><Icon name="pencil-outline" /></a>}>
      <ul className="-my-1">
        {pickups.map((p) => (
          <li key={p.bin.id} className="flex min-h-[42px] items-center gap-3">
            <Icon name="trash-can" className="flex-none text-[22px]" style={{ color: p.hex }} />
            <span className="min-w-0 flex-1 truncate font-semibold">{p.bin.name}</span>
            <span className={clsx("num flex-none text-[14px]", p.days <= 1 ? "font-semibold text-accent" : "text-muted")}>{p.when}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
