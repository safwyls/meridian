import { useEffect, useMemo, useState } from "react";
import { call } from "../lib/ha";
import { domainOf, iconOf, nameOf, stateText, UNAVAILABLE } from "../lib/entity";
import { isOffline, mediaRoles, useUnits, type Unit } from "../lib/devices";
import { useEntity, useStore } from "../lib/store";
import { Todo } from "../components/controls";
import { AutoTile } from "../components/lovelace";
import { CamerasPanel, ChargerCard, ClimatePanel, Columns, MediaPanel, OfflinePanel, Panel, PrinterLine, WeatherPanel, useCharger, type Item } from "../components/panels";
import { runTap } from "../components/Tile";
import { Icon, Switch } from "../components/ui";
import { useStatusLine } from "../lib/summary";
import { useBins } from "../lib/bins";
import { BinsPanel } from "../components/panels";

/** Wall-clock time, redrawn on the minute. */
function Clock({ greeting }: { greeting: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let t: number;
    const tick = () => { setNow(new Date()); t = window.setTimeout(tick, 60000 - (Date.now() % 60000) + 50); };
    t = window.setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
    const wake = () => document.visibilityState === "visible" && setNow(new Date());
    document.addEventListener("visibilitychange", wake);
    return () => { clearTimeout(t); document.removeEventListener("visibilitychange", wake); };
  }, []);
  const parts = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).formatToParts(now);
  const time = parts.filter((p) => p.type !== "dayPeriod").map((p) => p.value).join("").trim(), period = parts.find((p) => p.type === "dayPeriod")?.value;
  return (
    <div className="flex items-end gap-4 lg:flex-col lg:items-start lg:gap-1.5">
      <time dateTime={now.toISOString()} className="num display whitespace-nowrap text-[clamp(44px,5vw,64px)] font-semibold leading-[0.9]">{time}{period && <span className="ml-1.5 text-[0.36em] font-medium text-muted">{period}</span>}</time>
      <p className="pb-0.5 text-[14px] leading-snug text-muted"><span className="block font-semibold text-ink">{now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</span>{greeting}</p>
    </div>
  );
}

function ScenePill({ id }: { id: string }) {
  const e = useEntity(id);
  const [done, setDone] = useState(false);
  if (!e) return null;
  return (
    <button type="button" className="btn h-10 flex-none rounded-full pl-3 pr-4" style={done ? { background: "var(--accent)", borderColor: "var(--accent)", color: "var(--on-accent)" } : undefined}
      onClick={() => { runTap(e); setDone(true); setTimeout(() => setDone(false), 900); }} onContextMenu={(ev) => { ev.preventDefault(); useStore.getState().openMoreInfo(id); }}>
      <Icon name={done ? "check" : iconOf(e)} className="text-[19px]" style={done ? undefined : { color: "var(--accent)" }} />{nameOf(e)}
    </button>
  );
}

function LightsByRoom({ lights }: { lights: Unit[] }) {
  const states = useStore((s) => s.states), areas = useStore((s) => s.areas);
  const rows = areas.map((a) => ({ a, ids: lights.filter((u) => u.areaId === a.area_id).map((u) => u.primary!) })).filter((r) => r.ids.length);
  const totalOn = lights.filter((u) => states[u.primary!]?.state === "on").length;
  if (!rows.length) return null;
  return (
    <Panel title="Lights" icon="lightbulb-group-outline" meta={totalOn ? `${totalOn} on` : "All off"}
      action={totalOn > 0 && <button type="button" className="btn h-8 text-[13.5px]" onClick={() => call("light", "turn_off", {}, { entity_id: lights.map((u) => u.primary!) }).catch(() => {})}>All off</button>}>
      <div className="-mx-1.5">{rows.map(({ a, ids }) => {
        const on = ids.filter((i) => states[i]?.state === "on");
        const avg = on.length ? Math.round(on.reduce((s, i) => s + (states[i].attributes.brightness ?? 255), 0) / on.length / 2.55) : 0;
        return (
          <div key={a.area_id} className="flex min-h-[42px] items-center gap-3 rounded-lg px-1.5 hover:bg-raised/60">
            <a href={`#/room/${a.area_id}`} className="flex min-w-0 flex-1 items-center gap-3 self-stretch">
              <Icon name={a.icon || "floor-plan"} className="w-5 text-center text-[19px]" style={{ color: on.length ? "#ffc46b" : "var(--faint)" }} />
              <span className="min-w-0 flex-1 truncate text-[14.5px]">{a.name}</span>
              <span className="num flex-none text-[13px] text-muted">{on.length ? `${on.length} of ${ids.length}${avg ? `, ${avg}%` : ""}` : ids.length === 1 ? "Off" : `${ids.length} off`}</span>
            </a>
            <Switch checked={on.length > 0} label={`${a.name} lights`} onChange={(v) => call("light", v ? "turn_on" : "turn_off", {}, { entity_id: ids }).catch(() => {})} />
          </div>);
      })}</div>
    </Panel>
  );
}

function ChargerIfBusy({ unit }: { unit: Unit }) { const { plugged } = useCharger(unit); return plugged ? <ChargerCard unit={unit} /> : null; }

export function Home() {
  const { units, media } = useUnits();
  const states = useStore((s) => s.states), user = useStore((s) => s.user), favorites = useStore((s) => s.prefs.favorites);
  const live = useMemo(() => units.filter((u) => !isOffline(u, states)), [units, states]);
  const offline = units.filter((u) => u.areaId && isOffline(u, states) && u.kind !== "other");
  const lights = live.filter((u) => u.kind === "light" && u.primary && !u.members && u.areaId);
  const climate = live.filter((u) => u.kind === "climate"), printers = units.filter((u) => u.kind === "printer"), chargers = live.filter((u) => u.kind === "charger");
  const ids = Object.keys(states);
  const scenes = ids.filter((i) => ["scene", "script"].includes(domainOf(i))).sort();
  const weather = ids.find((i) => i.startsWith("weather.")), people = ids.filter((i) => i.startsWith("person."));
  const todos = ids.filter((i) => i.startsWith("todo.") && Number(states[i].state) > 0);
  const players = media.filter((g) => { const r = mediaRoles(g, states); return !r.offline && (r.active || g.areaId); });

  const line = useStatusLine();
  const bins = useBins();

  const updates = ids.filter((i) => i.startsWith("update.") && states[i].state === "on");
  const lowBatt = ids.filter((i) => states[i].attributes.device_class === "battery" && i.startsWith("sensor.") && !UNAVAILABLE.has(states[i].state) && Number(states[i].state) <= 15);
  const problems = ids.filter((i) => i.startsWith("binary_sensor.") && states[i].state === "on" && ["problem", "smoke", "gas", "moisture", "safety"].includes(states[i].attributes.device_class));
  const hour = new Date().getHours();
  const greeting = hour < 5 ? "Late night" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const favs = favorites.filter((f) => states[f]);
  const lightRooms = new Set(lights.map((u) => u.areaId)).size, cams = live.filter((u) => u.kind === "camera" && u.primary).length;
  const busyChargers = chargers.filter((u) => /charging|plugged/i.test(`${states[u.parts!.status]?.state} ${states[u.parts!.cable]?.state}`) && !/not plugged/i.test(states[u.parts!.cable]?.state || ""));
  const items: Item[] = [];
  if (favs.length) items.push({ key: "fav", pin: 0, h: 70 + Math.ceil(favs.length / 2) * 76, node: <Panel title="Favourites" icon="star-outline"><div className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]">{favs.map((id) => <AutoTile key={id} id={id} />)}</div></Panel> });
  if (players.length) items.push({ key: "media", pin: 0, h: 270, node: <MediaPanel groups={players} title="Now playing" /> });
  if (lightRooms) items.push({ key: "lights", pin: 1, h: 64 + lightRooms * 42, node: <LightsByRoom lights={lights} /> });
  
  climate.forEach((u) => items.push({ key: u.key, pin: 2, h: 250, node: <ClimatePanel unit={u} /> }));
  if (printers.length) items.push({ key: "printers", pin: 2, h: 60 + printers.length * 52, node: <Panel title="3D printers" icon="printer-3d-nozzle"><div className="-mx-1">{printers.map((u) => <PrinterLine key={u.key} unit={u} />)}</div></Panel> });
  if (bins.pickups.length) items.push({ key: "bins", h: 62 + bins.pickups.length * 42, node: <BinsPanel /> });
  busyChargers.forEach((u) => items.push({ key: u.key, pin: 0, h: 250, node: <ChargerIfBusy unit={u} /> }));
  if (cams) items.push({ key: "cams", h: 60 + Math.ceil(cams / 2) * 130, node: <CamerasPanel units={live} /> });
  todos.forEach((t) => items.push({ key: t, h: 130 + Number(states[t].state) * 44, node: <Panel title={nameOf(states[t])} icon="clipboard-list-outline" meta={stateText(states[t])}><Todo id={t} /></Panel> }));
  if (offline.length) items.push({ key: "offline", h: 80 + Math.ceil(offline.length / 2) * 34, node: <OfflinePanel units={offline} /> });

  return (
    <>
      <header className="mb-4 grid items-start gap-x-6 gap-y-3 lg:grid-cols-[auto_minmax(0,1fr)_auto]">
        <Clock greeting={`${greeting}${user?.name ? `, ${user.name.split(" ")[0]}` : ""}`} />
        <h1 className="display max-w-[38ch] self-center text-[clamp(19px,2.1vw,28px)] font-semibold leading-[1.18] lg:line-clamp-3">{line}</h1>
        {weather && <div className="lg:w-[300px] lg:row-span-1"><WeatherPanel id={weather} compact /></div>}
        <div className="no-bar -mx-1 flex flex-wrap items-center gap-2 px-1 lg:col-span-3 lg:flex-nowrap lg:overflow-x-auto">
          {bins.reminder && <a className="chip flex-none border-accent text-accent" href="#/settings"><Icon name="trash-can-outline" />{bins.reminder.text}</a>}
          {scenes.map((id) => <ScenePill key={id} id={id} />)}
          {scenes.length > 0 && <span className="mx-1 hidden h-6 w-px flex-none bg-line lg:block" />}
          {people.map((p) => { const e = states[p]; return <button key={p} type="button" className="chip flex-none" onClick={() => useStore.getState().openMoreInfo(p)}><span className={`h-2 w-2 rounded-full ${e.state === "home" ? "bg-good" : "bg-faint"}`} />{nameOf(e)} is {e.state === "home" ? "home" : e.state === "not_home" ? "away" : `at ${e.state}`}</button>; })}
          {problems.map((i) => <button key={i} type="button" className="chip flex-none border-bad text-bad" onClick={() => useStore.getState().openMoreInfo(i)}><Icon name="alert-circle-outline" />{nameOf(states[i])}</button>)}
          {lowBatt.map((i) => <button key={i} type="button" className="chip flex-none border-warn text-warn" onClick={() => useStore.getState().openMoreInfo(i)}><Icon name="battery-alert-variant-outline" />{nameOf(states[i]).replace(/ battery( level)?$/i, "")} at {stateText(states[i])}</button>)}
          {updates.length > 0 && <a className="chip flex-none" href="#/all/update"><Icon name="package-up" />{updates.length} update{updates.length === 1 ? "" : "s"} waiting</a>}
        </div>
      </header>

      <Columns items={items} />
    </>
  );
}
