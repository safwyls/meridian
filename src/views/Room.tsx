import { useMemo } from "react";
import { call } from "../lib/ha";
import { stateText, UNAVAILABLE } from "../lib/entity";
import { isOffline, mediaRoles, pickReadings, useUnits } from "../lib/devices";
import { useStore } from "../lib/store";
import { CamerasPanel, ChargerCard, ClimatePanel, Columns, DeviceCard, LightsPanel, MediaPanel, OfflinePanel, PrinterCard, SensorsPanel, SwitchesPanel, type Item } from "../components/panels";
import { Empty, Icon } from "../components/ui";

export function Room({ areaId }: { areaId: string }) {
  const none = areaId === "_none";
  const area = useStore((s) => s.areas.find((a) => a.area_id === areaId));
  const floor = useStore((s) => s.floors.find((f) => f.floor_id === area?.floor_id));
  const states = useStore((s) => s.states);
  const all = useUnits();
  const inRoom = useMemo(() => all.units.filter((u) => (none ? !u.areaId : u.areaId === areaId)), [all, areaId, none]);
  const media = all.media.filter((g) => (none ? !g.areaId : g.areaId === areaId));
  const linked = new Set(inRoom.flatMap((u) => u.linked || []));
  const live = inRoom.filter((u) => !isOffline(u, states) && !linked.has(u.key));
  const offline = inRoom.filter((u) => isOffline(u, states) && !linked.has(u.key) && u.kind !== "other");
  const of = (...k: string[]) => live.filter((u) => k.includes(u.kind));
  const lights = of("light").filter((u) => u.primary), cards = live.filter((u) => ["appliance", "cover", "lock"].includes(u.kind));
  const sensors = live.filter((u) => (u.kind === "sensor" || u.kind === "other") && pickReadings(u, states, 1).length);
  const players = media.filter((g) => !mediaRoles(g, states).offline);
  const cams = of("camera").filter((u) => u.primary);
  const items: Item[] = [];
  const singles = lights.filter((u) => !u.members).length, many = singles > 4;
  if (lights.length) items.push({ key: "lights", pin: 0, h: 70 + Math.ceil(singles / 2) * 76 + (lights.length - singles) * 76, node: <LightsPanel units={lights} prefix={area?.name} /> });
  if (players.length) items.push({ key: "media", h: 250, node: <MediaPanel groups={players} /> });
  of("climate").forEach((u) => items.push({ key: u.key, h: 220, node: <ClimatePanel unit={u} /> }));
  of("printer").forEach((u) => items.push({ key: u.key, h: 400, node: <PrinterCard unit={u} units={all.units} /> }));
  of("charger").forEach((u) => items.push({ key: u.key, h: 250, node: <ChargerCard unit={u} /> }));
  if (cams.length) items.push({ key: "cams", h: 60 + (cams.length > 1 ? Math.ceil(cams.length / 2) * 130 : 260), node: <CamerasPanel units={live} /> });
  if (of("switch").length) items.push({ key: "switches", h: 70 + Math.ceil(of("switch").length / 2) * 76, node: <SwitchesPanel units={of("switch")} prefix={area?.name} /> });
  cards.forEach((u) => items.push({ key: u.key, h: 260, node: <DeviceCard unit={u} /> }));
  if (sensors.length) items.push({ key: "sensors", h: 60 + sensors.length * 48, node: <SensorsPanel units={sensors} /> });
  if (offline.length) items.push({ key: "offline", h: 110, node: <OfflinePanel units={offline} /> });
  const panels = items.length;

  const ids = lights.filter((u) => !u.members).map((u) => u.primary!), on = ids.filter((i) => states[i]?.state === "on").length;
  const reading = (dc: string) => inRoom.flatMap((u) => u.entities).map((i) => states[i]).find((e) => e && e.entity_id.startsWith("sensor.") && e.attributes.device_class === dc && !UNAVAILABLE.has(e.state) && !/outdoor|nozzle|bed|ams|chamber/i.test(e.entity_id));
  const temp = reading("temperature"), hum = reading("humidity");

  return (
    <>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-0.5 text-[13.5px] text-muted">{floor ? floor.name : none ? "Entities without a room" : "Room"}</p>
          <h1 className="display flex items-center gap-3 text-[clamp(26px,3.4vw,36px)] font-semibold leading-none">{area?.icon && <Icon name={area.icon} className="text-[0.8em] text-muted" />}{area?.name || "Not in a room"}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {temp && <button type="button" className="chip h-9" onClick={() => useStore.getState().openMoreInfo(temp.entity_id)}><Icon name="thermometer" />{stateText(temp)}</button>}
          {hum && <button type="button" className="chip h-9" onClick={() => useStore.getState().openMoreInfo(hum.entity_id)}><Icon name="water-percent" />{stateText(hum)}</button>}
          {ids.length > 0 && <button type="button" className="btn" onClick={() => call("light", on ? "turn_off" : "turn_on", {}, { entity_id: ids }).catch(() => {})}><Icon name={on ? "lightbulb-off-outline" : "lightbulb-on-outline"} className="text-[18px]" />{on ? "Lights off" : "Lights on"}</button>}
        </div>
      </header>

      {!panels ? <Empty icon="sofa-outline" title="Nothing to show in this room">Assign devices to this room in Home Assistant and they appear here.</Empty> : (
        <Columns items={items} wideFirst={many} />
      )}
      <p className="mt-4 text-[13px] text-faint"><a className="font-semibold text-muted hover:text-ink" href={`#/all/room/${areaId}`}>Every entity in this room</a>, including diagnostics, settings and light segments.</p>
    </>
  );
}
