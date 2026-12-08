import clsx from "clsx";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { toast } from "sonner";
import { act, call, subscribe, url, ws } from "../lib/ha";
import { activeColor, domainOf, nameOf, relTime, stateText, titleCase, UNAVAILABLE, weatherIcon } from "../lib/entity";
import { useStore } from "../lib/store";
import type { HassEntity } from "../lib/types";
import { CameraTile } from "./Tile";
import { Icon, Select, Slider, Switch, useHeld } from "./ui";

const has = (e: HassEntity, bit: number) => ((e.attributes.supported_features ?? 0) & bit) !== 0;
const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex min-h-[44px] items-center justify-between gap-4"><span className="text-[14px] text-muted">{label}</span><div className="flex min-w-0 items-center gap-2">{children}</div></div>
);
const Labeled = ({ label, value, children }: { label: string; value?: string; children: ReactNode }) => (
  <div><div className="flex justify-between text-[13.5px]"><span className="text-muted">{label}</span><span className="num font-semibold">{value}</span></div>{children}</div>
);
const Btn = ({ icon, label, onClick, primary, disabled, wide }: { icon?: string; label: string; onClick: () => void; primary?: boolean; disabled?: boolean; wide?: boolean }) => (
  <button type="button" className={clsx("btn", primary && "btn-primary", wide && "flex-1")} disabled={disabled} onClick={onClick}>{icon && <Icon name={icon} className="text-[18px]" />}{label}</button>
);
const IconBtn = ({ icon, label, onClick, big, disabled }: { icon: string; label: string; onClick: () => void; big?: boolean; disabled?: boolean }) => (
  <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className={clsx("btn btn-icon rounded-full", big ? "h-14 w-14 text-[28px]" : "h-11 w-11 text-[22px]")}><Icon name={icon} /></button>
);
function Chips({ value, options, onChange, format = titleCase }: { value?: string; options: string[]; onChange: (v: string) => void; format?: (s: string) => string }) {
  const [shown, hold] = useHeld(value, 5000);
  return <div className="flex flex-wrap gap-1.5">{options.map((o) => <button key={o} type="button" className="chip" data-on={o === shown} onClick={() => { hold(o); onChange(o); }}>{format(o)}</button>)}</div>;
}
function Stepper({ value, step = 1, min, max, onChange, unit, big }: { value: number; step?: number; min?: number; max?: number; onChange: (v: number) => void; unit?: string; big?: boolean }) {
  const [shown, hold] = useHeld(value, 6000);
  const go = (d: number) => { const v = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, +(shown + d).toFixed(2))); hold(v); onChange(v); };
  return (
    <div className="flex items-center gap-3">
      <IconBtn icon="minus" label="Decrease" onClick={() => go(-step)} />
      <span className={clsx("num display min-w-[3ch] text-center font-semibold", big ? "text-[52px] leading-none" : "text-[22px]")}>{shown}{unit && <span className={clsx("text-muted", big ? "text-[24px]" : "text-[15px]")}>{unit}</span>}</span>
      <IconBtn icon="plus" label="Increase" onClick={() => go(step)} />
    </div>
  );
}

// ---------------------------------------------------------------- lights
const SWATCHES: [string, number[]][] = [["Warm white", [255, 190, 120]], ["White", [255, 244, 229]], ["Red", [255, 60, 50]], ["Orange", [255, 130, 30]], ["Yellow", [255, 220, 40]], ["Green", [60, 220, 90]], ["Cyan", [40, 210, 230]], ["Blue", [50, 110, 255]], ["Violet", [150, 80, 255]], ["Pink", [255, 80, 180]]];
function Light({ e }: { e: HassEntity }) {
  const a = e.attributes, id = e.entity_id, modes: string[] = a.supported_color_modes || [];
  const dimmable = modes.some((m) => m !== "onoff"), temp = modes.includes("color_temp"), color = modes.some((m) => ["hs", "rgb", "rgbw", "rgbww", "xy"].includes(m));
  const on = e.state === "on";
  return (
    <div className="space-y-4">
      <Row label="Power"><Switch checked={on} label="Power" onChange={(v) => act(id, v ? "turn_on" : "turn_off")} /></Row>
      {dimmable && <Labeled label="Brightness" value={on && a.brightness != null ? `${Math.round((a.brightness / 255) * 100)}%` : "Off"}>
        <Slider label="Brightness" value={on ? Math.round(((a.brightness ?? 255) / 255) * 100) : 0} color={activeColor(e)} onCommit={(v) => (v <= 0 ? act(id, "turn_off") : act(id, "turn_on", { brightness_pct: v }))} />
      </Labeled>}
      {temp && <Labeled label="Colour temperature" value={a.color_temp_kelvin ? `${a.color_temp_kelvin} K` : ""}>
        <Slider label="Colour temperature" min={a.min_color_temp_kelvin ?? 2000} max={a.max_color_temp_kelvin ?? 6500} step={50} value={a.color_temp_kelvin ?? 3000} color="linear-gradient(90deg,#ffb45e,#fff1dc,#cfe3ff)" onCommit={(v) => act(id, "turn_on", { color_temp_kelvin: v })} />
      </Labeled>}
      {color && <div><p className="mb-2 text-[13.5px] text-muted">Colour</p>
        <div className="flex flex-wrap gap-2">{SWATCHES.map(([label, rgb]) => (
          <button key={label} type="button" aria-label={label} title={label} onClick={() => act(id, "turn_on", { rgb_color: rgb })} className="h-9 w-9 rounded-full border-2 border-surface outline outline-1 outline-line" style={{ background: `rgb(${rgb.join(",")})` }} />
        ))}
          <label className="relative grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-line bg-raised" title="Pick any colour"><Icon name="eyedropper-variant" />
            <input type="color" className="absolute inset-0 cursor-pointer opacity-0" onChange={(ev) => { const h = ev.target.value; act(id, "turn_on", { rgb_color: [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) }); }} /></label>
        </div></div>}
      {a.effect_list?.length > 0 && <Row label="Effect"><Select label="Effect" value={a.effect} options={a.effect_list} onChange={(v) => act(id, "turn_on", { effect: v })} className="max-w-[220px]" /></Row>}
    </div>
  );
}

// ---------------------------------------------------------------- climate
function Climate({ e }: { e: HassEntity }) {
  const a = e.attributes, id = e.entity_id, step = a.target_temp_step || 1;
  const range = a.target_temp_low != null && a.target_temp_high != null;
  return (
    <div className="space-y-5">
      <div className="flex flex-col items-center gap-1 rounded-2xl bg-raised py-5" style={{ "--c": activeColor(e) } as CSSProperties}>
        <p className="text-[13.5px] font-semibold" style={{ color: e.state === "off" ? "var(--muted)" : "var(--c)" }}>{a.hvac_action ? titleCase(a.hvac_action) : titleCase(e.state)}</p>
        {e.state === "off" ? <p className="display py-3 text-[40px] font-semibold text-muted">Off</p>
          : range ? <div className="flex gap-6 py-1">
            <div className="text-center"><p className="text-[12.5px] text-muted">Heat to</p><Stepper value={a.target_temp_low} step={step} min={a.min_temp} max={a.target_temp_high} unit="°" onChange={(v) => act(id, "set_temperature", { target_temp_low: v, target_temp_high: a.target_temp_high })} /></div>
            <div className="text-center"><p className="text-[12.5px] text-muted">Cool to</p><Stepper value={a.target_temp_high} step={step} min={a.target_temp_low} max={a.max_temp} unit="°" onChange={(v) => act(id, "set_temperature", { target_temp_low: a.target_temp_low, target_temp_high: v })} /></div>
          </div>
            : a.temperature != null ? <Stepper big value={a.temperature} step={step} min={a.min_temp} max={a.max_temp} unit="°" onChange={(v) => act(id, "set_temperature", { temperature: v })} /> : null}
        <p className="num text-[13.5px] text-muted">
          {a.current_temperature != null && `Now ${a.current_temperature}°`}{a.current_humidity != null && `, ${a.current_humidity}% humidity`}
        </p>
      </div>
      {a.hvac_modes?.length > 0 && <div><p className="mb-2 text-[13.5px] text-muted">Mode</p><Chips value={e.state} options={a.hvac_modes} onChange={(v) => act(id, "set_hvac_mode", { hvac_mode: v })} /></div>}
      {a.preset_modes?.length > 0 && <Row label="Preset"><Select label="Preset" value={a.preset_mode} options={a.preset_modes.map((v: string) => ({ value: v, label: titleCase(v) }))} onChange={(v) => act(id, "set_preset_mode", { preset_mode: v })} /></Row>}
      {a.fan_modes?.length > 0 && <Row label="Fan"><Select label="Fan" value={a.fan_mode} options={a.fan_modes.map((v: string) => ({ value: v, label: titleCase(v) }))} onChange={(v) => act(id, "set_fan_mode", { fan_mode: v })} /></Row>}
      {a.swing_modes?.length > 0 && <Row label="Swing"><Select label="Swing" value={a.swing_mode} options={a.swing_modes.map((v: string) => ({ value: v, label: titleCase(v) }))} onChange={(v) => act(id, "set_swing_mode", { swing_mode: v })} /></Row>}
    </div>
  );
}

// ---------------------------------------------------------------- media
export function MediaArt({ e, className }: { e: HassEntity; className?: string }) {
  const pic = url(e.attributes.entity_picture);
  return pic ? <img src={pic} alt="" className={clsx("object-cover", className)} /> : <span className={clsx("grid place-items-center bg-raised text-faint", className)}><Icon name={e.attributes.device_class === "speaker" ? "speaker" : "television-play"} className="text-[32px]" /></span>;
}
export function Media({ e, compact }: { e: HassEntity; compact?: boolean }) {
  const a = e.attributes, id = e.entity_id, off = ["off", "standby", "unavailable"].includes(e.state), playing = e.state === "playing";
  const sub = [a.media_series_title, a.media_artist, a.media_album_name].filter(Boolean).join(", ") || a.app_name || titleCase(e.state);
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <MediaArt e={e} className={clsx("flex-none rounded-xl", compact ? "h-16 w-16" : "h-24 w-24")} />
        <div className="min-w-0 flex-1">
          <p className="text-[12.5px] font-semibold text-cool">{playing ? "Now playing" : titleCase(e.state)}{a.app_name && !off ? ` on ${a.app_name}` : ""}</p>
          <p className="display truncate text-[19px] font-semibold leading-tight">{a.media_title || (off ? "Nothing playing" : nameOf(e))}</p>
          <p className="truncate text-[13.5px] text-muted">{a.media_title ? sub : ""}</p>
        </div>
        {(has(e, 128) || has(e, 256)) && <IconBtn icon="power" label={off ? "Turn on" : "Turn off"} onClick={() => act(id, off ? "turn_on" : "turn_off")} />}
      </div>
      {!off && <div className="flex items-center justify-center gap-3">
        {has(e, 32768) && <IconBtn icon={a.shuffle ? "shuffle" : "shuffle-disabled"} label="Shuffle" onClick={() => act(id, "shuffle_set", { shuffle: !a.shuffle })} />}
        <IconBtn icon="skip-previous" label="Previous" disabled={!has(e, 16)} onClick={() => act(id, "media_previous_track")} />
        <IconBtn big icon={playing ? "pause" : "play"} label={playing ? "Pause" : "Play"} onClick={() => act(id, "media_play_pause")} />
        <IconBtn icon="skip-next" label="Next" disabled={!has(e, 32)} onClick={() => act(id, "media_next_track")} />
        {has(e, 4096) && <IconBtn icon="stop" label="Stop" onClick={() => act(id, "media_stop")} />}
      </div>}
      {!off && a.volume_level != null && <div className="flex items-center gap-3">
        <IconBtn icon={a.is_volume_muted ? "volume-off" : "volume-high"} label={a.is_volume_muted ? "Unmute" : "Mute"} onClick={() => act(id, "volume_mute", { is_volume_muted: !a.is_volume_muted })} />
        <div className="flex-1"><Slider label="Volume" value={Math.round(a.volume_level * 100)} color="var(--cool)" onCommit={(v) => act(id, "volume_set", { volume_level: v / 100 })} /></div>
        <span className="num w-10 text-right text-[13.5px] text-muted">{Math.round(a.volume_level * 100)}%</span>
      </div>}
      {!compact && a.source_list?.length > 0 && <Row label="Source"><Select label="Source" value={a.source} options={a.source_list} onChange={(v) => act(id, "select_source", { source: v })} className="max-w-[230px]" /></Row>}
      {!compact && a.sound_mode_list?.length > 0 && <Row label="Sound mode"><Select label="Sound mode" value={a.sound_mode} options={a.sound_mode_list} onChange={(v) => act(id, "select_sound_mode", { sound_mode: v })} className="max-w-[230px]" /></Row>}
    </div>
  );
}

// ---------------------------------------------------------------- weather
export function Forecast({ id, days = 6 }: { id: string; days?: number }) {
  const [fc, setFc] = useState<any[] | null>(null);
  useEffect(() => subscribe<any>({ type: "weather/subscribe_forecast", entity_id: id, forecast_type: "daily" }, (m) => setFc(m?.forecast || [])), [id]);
  if (!fc?.length) return null;
  return (
    <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${Math.min(days, fc.length)}, minmax(0, 1fr))` }}>
      {fc.slice(0, days).map((d, i) => (
        <div key={d.datetime} className="flex flex-col items-center gap-0.5 rounded-xl py-2 text-center">
          <span className="text-[12.5px] text-muted">{i === 0 ? "Today" : new Date(d.datetime).toLocaleDateString(undefined, { weekday: "short" })}</span>
          <Icon name={weatherIcon(d.condition)} className="text-[24px] text-cool" />
          <span className="num text-[14px] font-semibold">{Math.round(d.temperature)}°</span>
          {d.templow != null && <span className="num text-[12.5px] text-faint">{Math.round(d.templow)}°</span>}
        </div>
      ))}
    </div>
  );
}
function Weather({ e }: { e: HassEntity }) {
  const a = e.attributes;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4"><Icon name={weatherIcon(e.state)} className="text-[56px] text-cool" />
        <div><p className="num display text-[44px] font-semibold leading-none">{a.temperature != null ? Math.round(a.temperature) : "–"}°</p><p className="text-muted">{stateText(e).split(",")[0]}</p></div></div>
      <div className="grid grid-cols-3 gap-2 text-[13.5px]">
        {a.humidity != null && <div className="rounded-xl bg-raised p-3"><p className="text-muted">Humidity</p><p className="num font-semibold">{a.humidity}%</p></div>}
        {a.wind_speed != null && <div className="rounded-xl bg-raised p-3"><p className="text-muted">Wind</p><p className="num font-semibold">{a.wind_speed} {a.wind_speed_unit}</p></div>}
        {a.pressure != null && <div className="rounded-xl bg-raised p-3"><p className="text-muted">Pressure</p><p className="num font-semibold">{a.pressure} {a.pressure_unit}</p></div>}
      </div>
      <Forecast id={e.entity_id} days={7} />
    </div>
  );
}

// ---------------------------------------------------------------- to-do
export function Todo({ id }: { id: string }) {
  const e = useStore((s) => s.states[id]);
  const [items, setItems] = useState<any[] | null>(null);
  const [text, setText] = useState("");
  const load = () => ws<any>({ type: "todo/item/list", entity_id: id }).then((r) => setItems(r?.items || [])).catch(() => setItems([]));
  useEffect(() => { load(); }, [id, e?.state, e?.last_updated]); // eslint-disable-line react-hooks/exhaustive-deps
  const svc = (service: string, data: Record<string, any>) => call("todo", service, data, { entity_id: id }).then(load).catch(() => {});
  const open = (items || []).filter((i) => i.status !== "completed"), done = (items || []).filter((i) => i.status === "completed");
  return (
    <div className="space-y-3">
      <form className="flex gap-2" onSubmit={(ev) => { ev.preventDefault(); if (text.trim()) { svc("add_item", { item: text.trim() }); setText(""); } }}>
        <input className="input flex-1" placeholder="Add an item" value={text} onChange={(ev) => setText(ev.target.value)} aria-label="New item" />
        <button className="btn btn-primary" type="submit" disabled={!text.trim()}>Add</button>
      </form>
      {items && !items.length && <p className="py-3 text-center text-muted">Nothing on this list.</p>}
      <ul>{[...open, ...done].map((i) => (
        <li key={i.uid} className="group flex items-center gap-3 border-b border-line py-2 last:border-0">
          <button type="button" aria-label={i.status === "completed" ? `Mark ${i.summary} not done` : `Mark ${i.summary} done`} onClick={() => svc("update_item", { item: i.uid, status: i.status === "completed" ? "needs_action" : "completed" })}
            className={clsx("grid h-6 w-6 flex-none place-items-center rounded-md border", i.status === "completed" ? "border-accent bg-accent text-on-accent" : "border-faint")}>{i.status === "completed" && <Icon name="check" />}</button>
          <span className={clsx("flex-1", i.status === "completed" && "text-faint line-through")}>{i.summary}</span>
          <button type="button" className="btn btn-ghost btn-icon h-8 w-8 text-faint" aria-label={`Remove ${i.summary}`} onClick={() => svc("remove_item", { item: [i.uid] })}><Icon name="close" /></button>
        </li>
      ))}</ul>
      {done.length > 0 && <button type="button" className="btn" onClick={() => svc("remove_completed_items", {})}>Clear {done.length} completed</button>}
    </div>
  );
}

// ---------------------------------------------------------------- small inline editors
function TextEditor({ e }: { e: HassEntity }) {
  const [v, setV] = useState(e.state);
  useEffect(() => setV(e.state), [e.state]);
  const a = e.attributes;
  return (
    <form className="flex gap-2" onSubmit={(ev) => { ev.preventDefault(); act(e.entity_id, "set_value", { value: v }); }}>
      <input className="input flex-1" type={a.mode === "password" ? "password" : "text"} value={UNAVAILABLE.has(v) ? "" : v} maxLength={a.max} onChange={(ev) => setV(ev.target.value)} aria-label={nameOf(e)} />
      <button className="btn btn-primary" type="submit" disabled={v === e.state}>Save</button>
    </form>
  );
}
function NumberEditor({ e }: { e: HassEntity }) {
  const a = e.attributes, id = e.entity_id, v = Number(e.state), min = a.min ?? 0, max = a.max ?? 100, step = a.step ?? 1;
  const [box, setBox] = useState(e.state);
  useEffect(() => setBox(e.state), [e.state]);
  if (isNaN(v)) return <p className="text-muted">{stateText(e)}</p>;
  const slider = a.mode !== "box" && (max - min) / step <= 500;
  return slider ? <Labeled label="Value" value={stateText(e)}><Slider label={nameOf(e)} value={v} min={min} max={max} step={step} onCommit={(n) => act(id, "set_value", { value: n })} /></Labeled>
    : <form className="flex items-center gap-2" onSubmit={(ev) => { ev.preventDefault(); act(id, "set_value", { value: Number(box) }); }}>
      <input className="input num flex-1" type="number" min={min} max={max} step={step} value={box} onChange={(ev) => setBox(ev.target.value)} aria-label={nameOf(e)} />
      {a.unit_of_measurement && <span className="text-muted">{a.unit_of_measurement}</span>}
      <button className="btn btn-primary" type="submit" disabled={box === e.state}>Set</button>
    </form>;
}
function DateTimeEditor({ e }: { e: HassEntity }) {
  const d = domainOf(e.entity_id), a = e.attributes, id = e.entity_id;
  const type = d === "time" ? "time" : d === "date" ? "date" : d === "datetime" ? "datetime-local" : a.has_date && a.has_time ? "datetime-local" : a.has_date ? "date" : "time";
  const val = d === "datetime" && !isNaN(Date.parse(e.state)) ? new Date(Date.parse(e.state) - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : e.state.replace(" ", "T");
  const send = (v: string) => {
    if (!v) return;
    if (d === "time") act(id, "set_value", { time: v }); else if (d === "date") act(id, "set_value", { date: v });
    else if (d === "datetime") act(id, "set_value", { datetime: new Date(v).toISOString() });
    else act(id, "set_datetime", type === "time" ? { time: v } : type === "date" ? { date: v } : { datetime: v.replace("T", " ") });
  };
  return <input className="input w-full" type={type} defaultValue={UNAVAILABLE.has(e.state) ? "" : val} key={e.state} onBlur={(ev) => ev.target.value !== val && send(ev.target.value)} aria-label={nameOf(e)} />;
}

// ---------------------------------------------------------------- dispatcher
export function Controls({ e }: { e: HassEntity }) {
  const d = domainOf(e.entity_id), id = e.entity_id, a = e.attributes, s = e.state;
  const confirm = (label: string, fn: () => void) => toast(`${label} ${nameOf(e)}?`, { action: { label, onClick: fn }, duration: 6000 });
  if (s === "unavailable" && !["camera", "image"].includes(d)) return <p className="rounded-xl bg-raised px-4 py-3 text-muted">This device is not responding. Controls come back when it reconnects.</p>;
  switch (d) {
    case "light": return <Light e={e} />;
    case "climate": return <Climate e={e} />;
    case "media_player": return <Media e={e} />;
    case "weather": return <Weather e={e} />;
    case "todo": return <Todo id={id} />;
    case "camera": return <CameraTile id={id} live />;
    case "image": return <CameraTile id={id} />;
    case "switch": case "input_boolean": case "siren": case "remote": case "group":
      return <Row label="Power"><Switch checked={s === "on"} label="Power" onChange={(v) => act(id, v ? "turn_on" : "turn_off", {}, d === "group" ? "homeassistant" : undefined)} /></Row>;
    case "automation": return <div className="space-y-3"><Row label="Enabled"><Switch checked={s === "on"} label="Enabled" onChange={(v) => act(id, v ? "turn_on" : "turn_off")} /></Row>
      <Row label={a.last_triggered ? `Last ran ${relTime(a.last_triggered)}` : "Never ran"}><Btn icon="play" label="Run now" onClick={() => act(id, "trigger", { skip_condition: true })} /></Row></div>;
    case "script": return <div className="flex gap-2"><Btn primary wide icon="play" label="Run" onClick={() => act(id, "turn_on")} />{s === "on" && <Btn wide icon="stop" label="Stop" onClick={() => act(id, "turn_off")} />}</div>;
    case "scene": return <Btn primary wide icon="palette" label="Activate" onClick={() => act(id, "turn_on")} />;
    case "button": case "input_button": return <Btn primary wide icon="gesture-tap" label="Press" onClick={() => (/restart|reboot|reset|factory/i.test(nameOf(e)) ? confirm("Press", () => act(id, "press")) : act(id, "press"))} />;
    case "cover": case "valve": {
      const open = d === "cover" ? "open_cover" : "open_valve", close = d === "cover" ? "close_cover" : "close_valve", stop = d === "cover" ? "stop_cover" : "stop_valve";
      const pos = a.current_position;
      return <div className="space-y-4">
        <div className="flex gap-2"><Btn wide icon="arrow-up" label="Open" disabled={pos === 100 || (pos == null && s === "open")} onClick={() => act(id, open)} /><Btn wide icon="stop" label="Stop" onClick={() => act(id, stop)} /><Btn wide icon="arrow-down" label="Close" disabled={s === "closed"} onClick={() => act(id, close)} /></div>
        {pos != null && <Labeled label="Position" value={`${pos}%`}><Slider label="Position" value={pos} onCommit={(v) => act(id, d === "cover" ? "set_cover_position" : "set_valve_position", { position: v })} /></Labeled>}
        {a.current_tilt_position != null && <Labeled label="Tilt" value={`${a.current_tilt_position}%`}><Slider label="Tilt" value={a.current_tilt_position} onCommit={(v) => act(id, "set_cover_tilt_position", { tilt_position: v })} /></Labeled>}
      </div>;
    }
    case "lock": return <div className="flex gap-2"><Btn wide primary={s !== "locked"} icon="lock" label="Lock" disabled={s === "locked"} onClick={() => act(id, "lock")} /><Btn wide icon="lock-open-variant" label="Unlock" disabled={s === "unlocked"} onClick={() => confirm("Unlock", () => act(id, "unlock"))} />{has(e, 1) && <Btn wide icon="door-open" label="Open" onClick={() => confirm("Open", () => act(id, "open"))} />}</div>;
    case "fan": return <div className="space-y-4">
      <Row label="Power"><Switch checked={s === "on"} label="Power" onChange={(v) => act(id, v ? "turn_on" : "turn_off")} /></Row>
      {a.percentage != null && <Labeled label="Speed" value={s === "on" ? `${a.percentage}%` : "Off"}><Slider label="Speed" value={s === "on" ? a.percentage : 0} step={a.percentage_step ? Math.max(1, Math.round(a.percentage_step)) : 1} onCommit={(v) => act(id, "set_percentage", { percentage: v })} /></Labeled>}
      {a.preset_modes?.length > 0 && <Row label="Preset"><Select label="Preset" value={a.preset_mode} options={a.preset_modes} onChange={(v) => act(id, "set_preset_mode", { preset_mode: v })} /></Row>}
      {a.oscillating != null && <Row label="Oscillate"><Switch checked={!!a.oscillating} label="Oscillate" onChange={(v) => act(id, "oscillate", { oscillating: v })} /></Row>}
      {a.direction && <Row label="Direction"><Chips value={a.direction} options={["forward", "reverse"]} onChange={(v) => act(id, "set_direction", { direction: v })} /></Row>}
    </div>;
    case "humidifier": return <div className="space-y-4">
      <Row label="Power"><Switch checked={s === "on"} label="Power" onChange={(v) => act(id, v ? "turn_on" : "turn_off")} /></Row>
      {a.humidity != null && <Labeled label="Target humidity" value={`${a.humidity}%`}><Slider label="Target humidity" value={a.humidity} min={a.min_humidity ?? 0} max={a.max_humidity ?? 100} color="var(--cool)" onCommit={(v) => act(id, "set_humidity", { humidity: v })} /></Labeled>}
      {a.available_modes?.length > 0 && <Row label="Mode"><Select label="Mode" value={a.mode} options={a.available_modes} onChange={(v) => act(id, "set_mode", { mode: v })} /></Row>}
    </div>;
    case "water_heater": return <div className="space-y-4">
      {a.temperature != null && <div className="flex justify-center rounded-2xl bg-raised py-5"><Stepper big value={a.temperature} min={a.min_temp} max={a.max_temp} unit="°" onChange={(v) => act(id, "set_temperature", { temperature: v })} /></div>}
      {a.operation_list?.length > 0 && <Chips value={a.operation_mode ?? s} options={a.operation_list} onChange={(v) => act(id, "set_operation_mode", { operation_mode: v })} />}
    </div>;
    case "vacuum": case "lawn_mower": return <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {d === "vacuum" ? <><Btn primary wide icon="play" label="Start" onClick={() => act(id, "start")} /><Btn wide icon="pause" label="Pause" onClick={() => act(id, "pause")} /><Btn wide icon="stop" label="Stop" onClick={() => act(id, "stop")} /><Btn wide icon="home-import-outline" label="Dock" onClick={() => act(id, "return_to_base")} />{has(e, 512) && <Btn wide icon="map-marker" label="Locate" onClick={() => act(id, "locate")} />}</>
          : <><Btn primary wide icon="play" label="Start mowing" onClick={() => act(id, "start_mowing")} /><Btn wide icon="pause" label="Pause" onClick={() => act(id, "pause")} /><Btn wide icon="home-import-outline" label="Dock" onClick={() => act(id, "dock")} /></>}
      </div>
      {a.fan_speed_list?.length > 0 && <Row label="Suction"><Select label="Suction" value={a.fan_speed} options={a.fan_speed_list} onChange={(v) => act(id, "set_fan_speed", { fan_speed: v })} /></Row>}
      {a.battery_level != null && <Row label="Battery"><span className="num font-semibold">{a.battery_level}%</span></Row>}
    </div>;
    case "alarm_control_panel": return <AlarmPanel e={e} />;
    case "select": case "input_select": return <Row label="Option"><Select label={nameOf(e)} value={s} options={a.options || []} onChange={(v) => act(id, "select_option", { option: v })} className="max-w-[260px]" /></Row>;
    case "number": case "input_number": return <NumberEditor e={e} />;
    case "text": case "input_text": return <TextEditor e={e} />;
    case "time": case "date": case "datetime": case "input_datetime": return <DateTimeEditor e={e} />;
    case "counter": return <div className="flex items-center justify-between"><Stepper value={Number(s)} step={a.step ?? 1} onChange={(v) => act(id, v > Number(s) ? "increment" : "decrement")} /><Btn icon="restore" label="Reset" onClick={() => act(id, "reset")} /></div>;
    case "timer": return <div className="flex flex-wrap gap-2">{s === "active" ? <Btn wide icon="pause" label="Pause" onClick={() => act(id, "pause")} /> : <Btn primary wide icon="play" label={s === "paused" ? "Resume" : "Start"} onClick={() => act(id, "start")} />}<Btn wide icon="close" label="Cancel" disabled={s === "idle"} onClick={() => act(id, "cancel")} /><Btn wide icon="check" label="Finish" disabled={s === "idle"} onClick={() => act(id, "finish")} /></div>;
    case "update": return <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 text-[13.5px]"><div className="rounded-xl bg-raised p-3"><p className="text-muted">Installed</p><p className="num font-semibold">{a.installed_version ?? "Unknown"}</p></div><div className="rounded-xl bg-raised p-3"><p className="text-muted">Latest</p><p className="num font-semibold">{a.latest_version ?? "Unknown"}</p></div></div>
      {a.in_progress ? <p className="text-muted">Installing{typeof a.update_percentage === "number" ? `, ${a.update_percentage}%` : ""}</p>
        : s === "on" && <div className="flex gap-2">{has(e, 1) && <Btn primary wide icon="download" label="Install update" onClick={() => confirm("Install", () => act(id, "install"))} />}<Btn wide label="Skip this version" onClick={() => act(id, "skip")} /></div>}
      {a.release_url && <a className="inline-flex items-center gap-1 text-[14px] font-semibold text-accent" href={a.release_url} target="_blank" rel="noreferrer">Read the release notes<Icon name="open-in-new" /></a>}
    </div>;
    case "person": case "device_tracker": return <div className="grid grid-cols-2 gap-2 text-[13.5px]"><div className="rounded-xl bg-raised p-3"><p className="text-muted">Location</p><p className="font-semibold">{stateText(e)}</p></div><div className="rounded-xl bg-raised p-3"><p className="text-muted">Since</p><p className="font-semibold">{relTime(e.last_changed)}</p></div></div>;
    default: return null;
  }
}

function AlarmPanel({ e }: { e: HassEntity }) {
  const [code, setCode] = useState("");
  const id = e.entity_id, armed = e.state.startsWith("armed") || e.state === "pending" || e.state === "triggered";
  const send = (service: string) => { act(id, service, e.attributes.code_format && code ? { code } : {}); setCode(""); };
  return <div className="space-y-3">
    {e.attributes.code_format && <input className="input w-full" inputMode={e.attributes.code_format === "number" ? "numeric" : "text"} type="password" placeholder="Code" value={code} onChange={(ev) => setCode(ev.target.value)} aria-label="Alarm code" />}
    <div className="flex flex-wrap gap-2">
      {armed ? <Btn primary wide icon="shield-off" label="Disarm" onClick={() => send("alarm_disarm")} /> : <>
        {has(e, 1) && <Btn wide icon="shield-home" label="Arm home" onClick={() => send("alarm_arm_home")} />}
        {has(e, 2) && <Btn wide icon="shield-lock" label="Arm away" onClick={() => send("alarm_arm_away")} />}
        {has(e, 4) && <Btn wide icon="shield-moon" label="Arm night" onClick={() => send("alarm_arm_night")} />}</>}
    </div>
  </div>;
}
