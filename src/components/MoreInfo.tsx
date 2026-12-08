import * as Collapsible from "@radix-ui/react-collapsible";
import { useEffect, useState, type CSSProperties } from "react";
import { setPrefs, ws } from "../lib/ha";
import { activeColor, areaOfEntity, domainOf, iconOf, isActive, nameOf, relTime, stateText, titleCase } from "../lib/entity";
import { useStore } from "../lib/store";
import { labelIn, splitEntities, useUnits } from "../lib/devices";
import { Controls } from "./controls";
import { EntityRow } from "./Row";
import { HistoryChart } from "./History";
import { Icon, Sheet } from "./ui";

const NO_HISTORY = new Set(["camera", "image", "todo", "scene", "button", "input_button", "weather", "update", "text", "input_text"]);

function EntityLog({ id }: { id: string }) {
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => {
    let dead = false;
    ws<any[]>({ type: "logbook/get_events", start_time: new Date(Date.now() - 24 * 3600e3).toISOString(), entity_ids: [id] }).then((r) => !dead && setRows((r || []).slice(-8).reverse())).catch(() => !dead && setRows([]));
    return () => { dead = true; };
  }, [id]);
  if (!rows?.length) return null;
  return (
    <div>
      <p className="mb-1 text-[13.5px] font-semibold">Recent activity</p>
      <ul className="text-[13.5px]">{rows.map((r, i) => (
        <li key={i} className="flex justify-between gap-3 border-b border-line py-1.5 last:border-0">
          <span>{r.message ? titleCase(r.message) : r.state ? titleCase(r.state) : "Changed"}</span>
          <span className="num flex-none text-faint">{relTime(r.when * 1000)}</span>
        </li>))}</ul>
    </div>
  );
}

export function MoreInfo() {
  const id = useStore((s) => s.moreInfo);
  const e = useStore((s) => (id ? s.states[id] : undefined));
  const close = () => useStore.getState().openMoreInfo(null);
  const prefs = useStore((s) => s.prefs);
  const areas = useStore((s) => s.areas);
  const hassUrl = useStore((s) => s.hassUrl), demo = useStore((s) => s.demo);
  const [hours, setHours] = useState(24);
  const { units } = useUnits();
  const states = useStore((s) => s.states);
  if (!id) return null;
  const d = domainOf(id);
  const area = areas.find((a) => a.area_id === areaOfEntity(id));
  const fav = prefs.favorites.includes(id), hidden = prefs.hidden.includes(id);
  const attrs = e ? Object.entries(e.attributes).filter(([k]) => !["friendly_name", "icon", "entity_picture", "access_token", "supported_features", "supported_color_modes"].includes(k)) : [];
  const unit = units.find((u) => u.deviceId && u.entities.includes(id));
  const sp = unit ? splitEntities({ ...unit, primary: undefined }, states) : null;
  const siblings = sp ? sp.controls.filter((i) => i !== id && !["unavailable", "unknown"].includes(states[i]?.state) || (i !== id && /^(button|input_button)\./.test(i))).slice(0, 6) : [];
  return (
    <Sheet open onClose={close} title={nameOf(e, id)}>
      <div className="p-5" style={{ "--c": activeColor(e) } as CSSProperties}>
        <div className="flex items-start gap-3">
          <span className="grid h-12 w-12 flex-none place-items-center rounded-2xl text-[26px]" style={isActive(e) ? { background: "color-mix(in srgb, var(--c) 22%, transparent)", color: "var(--c)" } : { background: "var(--raised)", color: "var(--muted)" }}><Icon name={iconOf(e)} /></span>
          <div className="min-w-0 flex-1">
            <p className="display text-[21px] font-semibold leading-tight">{nameOf(e, id)}</p>
            <p className="num text-[14px] text-muted">{stateText(e)}{area ? `, ${area.name}` : ""}{e && !["scene", "button", "input_button"].includes(d) ? `, since ${relTime(e.last_changed)}` : ""}</p>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" aria-label={fav ? "Remove from favourites" : "Add to favourites"} title={fav ? "Remove from favourites" : "Add to favourites"}
            onClick={() => setPrefs({ favorites: fav ? prefs.favorites.filter((f) => f !== id) : [...prefs.favorites, id] })}><Icon name={fav ? "star" : "star-outline"} style={fav ? { color: "var(--accent)" } : undefined} /></button>
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Close" onClick={close}><Icon name="close" /></button>
        </div>

        {e && <div className="mt-5"><Controls e={e} /></div>}

        {e && !NO_HISTORY.has(d) && (
          <div className="mt-6">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[13.5px] font-semibold">History</p>
              <div className="flex gap-1">{[[6, "6 hours"], [24, "Day"], [168, "Week"]].map(([h, label]) => <button key={h} type="button" className="chip h-7 px-2.5 text-[12.5px]" data-on={hours === h} onClick={() => setHours(h as number)}>{label}</button>)}</div>
            </div>
            <HistoryChart ids={[id]} hours={hours} />
          </div>
        )}
        {e && !["sensor", "camera", "image", "todo", "weather"].includes(d) && <div className="mt-5"><EntityLog id={id} /></div>}

        {unit && siblings.length > 0 && (
          <div className="mt-5">
            <div className="mb-0.5 flex items-center justify-between"><p className="text-[13.5px] font-semibold">Also on {unit.name}</p><button type="button" className="text-[13px] font-semibold text-muted hover:text-ink" onClick={() => { close(); useStore.getState().openDevice(unit.key); }}>All {unit.entities.length} entities</button></div>
            {siblings.map((i) => <EntityRow key={i} id={i} name={labelIn(unit, i)} />)}
          </div>
        )}

        {attrs.length > 0 && (
          <Collapsible.Root className="mt-5">
            <Collapsible.Trigger className="group flex w-full items-center justify-between text-[13.5px] font-semibold">Details<Icon name="chevron-down" className="text-[18px] text-muted transition-transform group-data-[state=open]:rotate-180" /></Collapsible.Trigger>
            <Collapsible.Content>
              <dl className="mt-2 text-[13px]">{attrs.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-line py-1.5 last:border-0"><dt className="flex-none text-muted">{titleCase(k)}</dt><dd className="num min-w-0 break-words text-right">{typeof v === "object" && v !== null ? (Array.isArray(v) && v.length < 12 && v.every((x) => typeof x !== "object") ? v.join(", ") : JSON.stringify(v)) : String(v)}</dd></div>
              ))}</dl>
            </Collapsible.Content>
          </Collapsible.Root>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4 text-[13px] text-muted">
          <code className="num select-all rounded bg-raised px-1.5 py-0.5 text-[12.5px]">{id}</code>
          <button type="button" className="font-semibold hover:text-ink" onClick={() => { setPrefs({ hidden: hidden ? prefs.hidden.filter((h) => h !== id) : [...prefs.hidden, id] }); if (!hidden) close(); }}>{hidden ? "Show on dashboards again" : "Hide from dashboards"}</button>
          {!demo && <a className="ml-auto inline-flex items-center gap-1 font-semibold hover:text-ink" href={`${hassUrl}/history?entity_id=${encodeURIComponent(id)}`} target="_blank" rel="noreferrer">Full history in Home Assistant<Icon name="open-in-new" /></a>}
        </div>
      </div>
    </Sheet>
  );
}
