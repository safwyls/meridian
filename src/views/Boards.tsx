import { useMemo, useState, type ReactNode } from "react";
import { act, call } from "../lib/ha";
import { areaOfEntity, stateText, titleCase, UNAVAILABLE } from "../lib/entity";
import { isOffline, labelIn, mediaRoles, splitEntities, useUnits, type Unit } from "../lib/devices";
import { useEntity, useStore } from "../lib/store";
import { CameraView } from "../components/Camera";
import { CompareChart, HistoryChart } from "../components/History";
import { ChargerCard, ClimatePanel, Columns, DeviceCard, LightsPanel, MediaCard, Panel, PrinterCard, Reading, WeatherPanel, type Item } from "../components/panels";
import { EntityRow } from "../components/Row";
import { Empty, Icon, Select } from "../components/ui";

export const BOARDS: { key: string; title: string; icon: string }[] = [
  { key: "lights", title: "Lights", icon: "lightbulb-group" }, { key: "climate", title: "Climate", icon: "thermostat" }, { key: "cameras", title: "Cameras", icon: "cctv" },
  { key: "media", title: "Media", icon: "play-box-multiple" }, { key: "printers", title: "3D printers", icon: "printer-3d-nozzle" }, { key: "charging", title: "Car charging", icon: "ev-station" },
];
/** Boards that have something to show in this home. */
export function useBoardList() {
  const { units, media } = useUnits();
  const has: Record<string, boolean> = { lights: units.some((u) => u.kind === "light"), climate: units.some((u) => u.kind === "climate"), cameras: units.some((u) => u.kind === "camera"), media: media.length > 0, printers: units.some((u) => u.kind === "printer"), charging: units.some((u) => u.kind === "charger") };
  return BOARDS.filter((b) => has[b.key]);
}

function Head({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return <header className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><h1 className="display text-[30px] font-semibold leading-tight">{title}</h1>{sub && <p className="num text-[13.5px] text-muted">{sub}</p>}</div><div className="flex flex-wrap items-center gap-2">{children}</div></header>;
}
const Range = ({ hours, set }: { hours: number; set: (h: number) => void }) => <div className="flex gap-1.5">{[[6, "6 hours"], [24, "Day"], [72, "3 days"], [168, "Week"]].map(([h, l]) => <button key={h} type="button" className="chip" data-on={hours === h} onClick={() => set(h as number)}>{l}</button>)}</div>;

// ---------------------------------------------------------------- lights
function Lights() {
  const { units } = useUnits();
  const states = useStore((s) => s.states), areas = useStore((s) => s.areas);
  const lights = units.filter((u) => u.kind === "light" && u.primary && !isOffline(u, states));
  const singles = lights.filter((u) => !u.members), on = singles.filter((u) => states[u.primary!]?.state === "on");
  const rooms = [...areas.map((a) => ({ id: a.area_id as string | null, name: a.name })), { id: null, name: "Not in a room" }].map((a) => ({ ...a, units: lights.filter((u) => (u.areaId ?? null) === a.id) })).filter((r) => r.units.length);
  const items: Item[] = rooms.map((r) => { const n = r.units.filter((u) => !u.members).length; return { key: r.id || "none", h: 70 + Math.ceil(n / 2) * 76 + (r.units.length - n) * 76, node: <LightsPanel units={r.units} title={r.name} prefix={r.name} /> }; });
  return (
    <>
      <Head title="Lights" sub={`${on.length} of ${singles.length} on across ${rooms.length} rooms`}>
        <button type="button" className="btn" disabled={!on.length} onClick={() => call("light", "turn_off", {}, { entity_id: singles.map((u) => u.primary!) }).catch(() => {})}><Icon name="lightbulb-off-outline" className="text-[18px]" />Everything off</button>
      </Head>
      {items.length ? <Columns items={items} /> : <Empty icon="lightbulb-off-outline" title="No lights found" />}
    </>
  );
}

// ---------------------------------------------------------------- climate
const BODY = /(nozzle|bed_|chamber|ams|target|esp_temp|dps310)/;
function ThermostatExtras({ unit }: { unit: Unit }) {
  const e = useEntity(unit.primary);
  const states = useStore((s) => s.states);
  if (!e) return null;
  const a = e.attributes, id = e.entity_id;
  const notes = unit.entities.filter((i) => /setpoint_status|next_period/.test(i) && !UNAVAILABLE.has(states[i]?.state));
  return (
    <div className="mt-3 space-y-1 border-t border-line pt-3">
      {a.fan_modes?.length > 0 && <div className="flex items-center justify-between gap-3"><span className="text-[13.5px] text-muted">Fan</span><Select label="Fan" value={a.fan_mode} options={(a.fan_modes as string[]).map((v) => ({ value: v, label: titleCase(v) }))} onChange={(v) => act(id, "set_fan_mode", { fan_mode: v })} className="h-9 text-[13.5px]" /></div>}
      {a.preset_modes?.length > 0 && <div className="flex items-center justify-between gap-3"><span className="text-[13.5px] text-muted">Hold</span><Select label="Hold" value={a.preset_mode} options={(a.preset_modes as string[]).map((v) => ({ value: v, label: v.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase()).replace(/ (\w)/g, (_, c) => " " + c.toLowerCase()) }))} onChange={(v) => act(id, "set_preset_mode", { preset_mode: v })} className="h-9 text-[13.5px]" /></div>}
      {notes.map((i) => <EntityRow key={i} id={i} name={labelIn(unit, i)} />)}
    </div>
  );
}
function Climate() {
  const { units } = useUnits();
  const states = useStore((s) => s.states), areas = useStore((s) => s.areas);
  const [hours, setHours] = useState(24);
  const live = units.filter((u) => !isOffline(u, states));
  const thermostats = live.filter((u) => u.kind === "climate"), humidifiers = live.filter((u) => u.primary?.startsWith("humidifier.") || u.primary?.startsWith("fan."));
  const weather = Object.keys(states).find((i) => i.startsWith("weather."));
  const sensors = (dc: string) => Object.keys(states).filter((i) => i.startsWith("sensor.") && states[i].attributes.device_class === dc && !UNAVAILABLE.has(states[i].state) && !BODY.test(i) && !/average/.test(i)).sort((a, b) => Number(/outdoor/.test(a)) - Number(/outdoor/.test(b)) || a.localeCompare(b));
  const temps = sensors("temperature"), hums = sensors("humidity");
  const areaName = (i: string) => areas.find((a) => a.area_id === areaOfEntity(i))?.name;
  const names = useMemo(() => Object.fromEntries([...temps, ...hums].map((i) => [i, /outdoor/.test(i) ? "Outside" : /thermostat/.test(i) ? "Thermostat" : areaName(i) || (states[i].attributes.friendly_name as string)])), [temps.join(), hums.join(), areas]); // eslint-disable-line react-hooks/exhaustive-deps
  const outside = temps.find((i) => /outdoor/.test(i));
  const items: Item[] = [];
  thermostats.forEach((u) => items.push({ key: u.key, pin: 0, h: 340, node: <ClimatePanel unit={u} extra={<ThermostatExtras unit={u} />} /> }));
  if (temps.length) items.push({ key: "tchart", pin: 1, h: 330, node: <Panel title="Temperature" icon="thermometer-lines"><CompareChart ids={temps} names={names} hours={hours} unit="°" /></Panel> });
  if (weather) items.push({ key: "weather", pin: 2, h: 190, node: <div className="mb-4"><WeatherPanel id={weather} days={6} /></div> });
  const places = [...new Set([...temps, ...hums].map((i) => names[i]))];
  const open = (i?: string) => i && useStore.getState().openMoreInfo(i);
  if (places.length) items.push({ key: "now", pin: 2, h: 90 + places.length * 40, node: (
    <Panel title="Right now" icon="home-thermometer-outline">
      <table className="w-full text-[14.5px]"><tbody>{places.map((pl) => { const t = temps.find((i) => names[i] === pl), h = hums.find((i) => names[i] === pl); return (
        <tr key={pl} className="border-b border-line last:border-0"><td className="py-2 text-muted">{pl}</td>
          <td className="num py-2 text-right font-semibold"><button type="button" onClick={() => open(t)}>{t ? stateText(states[t]) : ""}</button></td>
          <td className="num w-[72px] py-2 text-right text-muted"><button type="button" onClick={() => open(h)}>{h ? stateText(states[h]) : ""}</button></td></tr>); })}</tbody></table>
    </Panel>) });
  if (hums.length) items.push({ key: "hchart", pin: 1, h: 330, node: <Panel title="Humidity" icon="water-percent"><CompareChart ids={hums} names={names} hours={hours} unit="%" /></Panel> });
  thermostats.forEach((u) => items.push({ key: u.key + "h", pin: 0, h: 150, node: <Panel title="Heating and cooling" icon="timeline-clock-outline"><HistoryChart ids={[u.primary!]} hours={hours} /></Panel> }));
  humidifiers.forEach((u) => items.push({ key: u.key, pin: 0, h: 220, node: <DeviceCard unit={u} /> }));
  const t = thermostats[0] && states[thermostats[0].primary!];
  return (
    <>
      <Head title="Climate" sub={[t && `${t.attributes.current_temperature}° inside`, outside && `${stateText(states[outside])} outside`, t && (t.attributes.hvac_action && t.attributes.hvac_action !== "idle" ? titleCase(t.attributes.hvac_action) : `${titleCase(t.state)}, idle`)].filter(Boolean).join(", ")}><Range hours={hours} set={setHours} /></Head>
      {items.length ? <Columns items={items} /> : <Empty icon="thermometer-off" title="No thermostats or climate sensors found" />}
    </>
  );
}

// ---------------------------------------------------------------- cameras
function Cameras() {
  const { units } = useUnits();
  const states = useStore((s) => s.states), areas = useStore((s) => s.areas);
  const [live, setLive] = useState(true);
  const cams = units.flatMap((u) => (u.kind === "camera" && u.primary && !isOffline(u, states) ? [{ id: u.primary, name: u.name.replace(/ camera$/i, ""), area: u.areaId }] : u.kind === "printer" && u.parts?.camera && !UNAVAILABLE.has(states[u.parts.camera]?.state) ? [{ id: u.parts.camera, name: `${u.name} printer`, area: u.areaId }] : []));
  return (
    <>
      <Head title="Cameras" sub={`${cams.length} cameras`}><button type="button" className="chip h-9" data-on={live} onClick={() => setLive(!live)}><Icon name={live ? "video" : "video-off-outline"} />{live ? "Live" : "Paused"}</button></Head>
      {cams.length ? <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr))]">{cams.map((c) => (
        <div key={c.id}><CameraView id={c.id} name={c.name} live={live} onOpen={() => useStore.getState().openMoreInfo(c.id)} /><p className="mt-1 px-1 text-[12.5px] text-faint">{areas.find((a) => a.area_id === c.area)?.name || ""}</p></div>))}</div>
        : <Empty icon="video-off-outline" title="No cameras found" />}
    </>
  );
}

// ---------------------------------------------------------------- media
function Media() {
  const { media } = useUnits();
  const states = useStore((s) => s.states), areas = useStore((s) => s.areas);
  const rank = (st?: string) => (st === "playing" ? 4 : st === "paused" ? 3 : st === "on" ? 2 : st === "idle" ? 1 : 0);
  const groups = media.map((g) => ({ g, r: mediaRoles(g, states) })).filter((x) => !x.r.offline).sort((a, b) => rank(b.r.info?.state) - rank(a.r.info?.state) || Number(!!b.g.areaId) - Number(!!a.g.areaId));
  const items: Item[] = groups.map(({ g, r }) => ({ key: g.key, h: 230, node: <Panel title={g.name} icon={r.info?.attributes.device_class === "speaker" ? "speaker" : "television"} meta={areas.find((a) => a.area_id === g.areaId)?.name}><MediaCard group={g} /></Panel> }));
  return (
    <>
      <Head title="Media" sub={`${groups.filter((x) => x.r.info?.state === "playing").length} playing, ${groups.length} players`} />
      {items.length ? <Columns items={items} /> : <Empty icon="television-off" title="No media players are responding" />}
    </>
  );
}

// ---------------------------------------------------------------- printers
function Printers() {
  const { units } = useUnits();
  const [hours, setHours] = useState(24);
  const printers = units.filter((u) => u.kind === "printer");
  const items: Item[] = printers.map((u, i) => ({ key: u.key, pin: i, h: 420, node: <PrinterCard unit={u} units={units} /> }));
  printers.forEach((u, i) => { const ids = [u.parts!.nozzle, u.parts!.bed].filter(Boolean); if (ids.length) items.push({ key: u.key + "t", pin: i, h: 320, node: <Panel title={`${u.name} temperatures`} icon="thermometer-lines"><CompareChart ids={ids} names={{ [u.parts!.nozzle]: "Nozzle", [u.parts!.bed]: "Bed" }} hours={hours} height={180} /></Panel> }); });
  if (printers.length) items.push({ key: "activity", pin: 2, h: 120 + printers.length * 50, node: <Panel title="Print activity" icon="timeline-clock-outline"><HistoryChart ids={printers.map((u) => u.parts!.status)} hours={hours} names={Object.fromEntries(printers.map((u) => [u.parts!.status, u.name]))} /></Panel> });
  const env = printers.flatMap((u) => units.filter((x) => u.linked?.includes(x.key)).flatMap((x) => x.entities.filter((i) => /ams_(humidity|temperature)$/.test(i)).map((i) => ({ i, label: `${u.name} AMS ${/humidity/.test(i) ? "humidity" : "temperature"}` }))));
  if (env.length) items.push({ key: "env", pin: 2, h: 80 + Math.ceil(env.length / 2) * 58, node: <Panel title="Filament storage" icon="water-percent"><div className="grid grid-cols-2 gap-1.5">{env.map((x) => <Reading key={x.i} id={x.i} label={x.label} />)}</div></Panel> });
  return (<><Head title="3D printers"><Range hours={hours} set={setHours} /></Head>{items.length ? <Columns items={items} /> : <Empty icon="printer-3d-nozzle-off" title="No printers found" />}</>);
}

// ---------------------------------------------------------------- charging
function Charging() {
  const { units } = useUnits();
  const states = useStore((s) => s.states);
  const [hours, setHours] = useState(24);
  const chargers = units.filter((u) => u.kind === "charger");
  const items: Item[] = [];
  chargers.forEach((u) => {
    const p = u.parts!, split = splitEntities(u, states), used = new Set(Object.values(p));
    const settings = [...split.controls, ...split.config].filter((i) => !used.has(i) || i === p.limit);
    items.push({ key: u.key, pin: 0, h: 250, node: <ChargerCard unit={u} title={chargers.length > 1 ? u.name : "Car charger"} /> });
    if (p.power) items.push({ key: u.key + "p", pin: 1, h: 300, node: <Panel title="Power" icon="flash"><HistoryChart ids={[p.power]} hours={hours} height={200} /></Panel> });
    if (settings.length) items.push({ key: u.key + "s", pin: 0, h: 70 + settings.length * 48, node: <Panel title="Schedule and settings" icon="tune-variant">{settings.map((i) => <EntityRow key={i} id={i} name={labelIn(u, i).replace(/^CPH50 /, "")} />)}</Panel> });
    const charts = [p.energy, p.cost].filter(Boolean);
    if (charts.length) items.push({ key: u.key + "e", pin: 2, h: 330, node: <Panel title="Energy and cost" icon="lightning-bolt">{charts.map((i) => <div key={i} className="mb-3 last:mb-0"><HistoryChart ids={[i]} hours={hours} height={120} names={{ [i]: i === p.energy ? "Energy this session" : "Cost this session" }} /></div>)}</Panel> });
    if (p.state || p.status) items.push({ key: u.key + "a", pin: 1, h: 140, node: <Panel title="Sessions" icon="timeline-clock-outline"><HistoryChart ids={[p.status]} hours={hours} /></Panel> });
  });
  return (<><Head title="Car charging"><Range hours={hours} set={setHours} /></Head>{items.length ? <Columns items={items} /> : <Empty icon="ev-station" title="No charger found" />}</>);
}

export function Board({ name }: { name: string }) {
  switch (name) {
    case "lights": return <Lights />;
    case "climate": return <Climate />;
    case "cameras": return <Cameras />;
    case "media": return <Media />;
    case "printers": return <Printers />;
    case "charging": return <Charging />;
    default: return <Empty icon="view-dashboard-outline" title="That dashboard does not exist" />;
  }
}
