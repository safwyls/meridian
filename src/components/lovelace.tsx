import clsx from "clsx";
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { subscribe, url, ws } from "../lib/ha";
import { activeColor, domainOf, iconOf, isActive, isPrimary, nameOf, relTime, stateText, titleCase } from "../lib/entity";
import { useEntity, useStore } from "../lib/store";
import { Controls, Forecast, Media, Todo } from "./controls";
import { HistoryChart } from "./History";
import { EntityRow } from "./Row";
import { ActionButton, CameraTile, ReadingTile, Tile } from "./Tile";
import { Empty, Icon } from "./ui";

type Card = Record<string, any>;
const READING = new Set(["sensor", "binary_sensor", "sun", "weather", "person", "device_tracker", "update", "event", "image"]);
const entId = (x: any): string | undefined => (typeof x === "string" ? x : x?.entity);
const cardName = (c: Card): string | undefined => (typeof c.name === "string" ? c.name : undefined);

/** Fill a streamline-card template: every [[name]] is replaced by its variable. */
function expandTemplate(card: Card, templates: Record<string, any> | undefined): Card | null {
  const t = templates?.[card.template];
  if (!t?.card) return null;
  const defaults = Array.isArray(t.default) ? Object.assign({}, ...t.default) : t.default || {};
  const given = Array.isArray(card.variables) ? Object.assign({}, ...card.variables) : card.variables || {};
  const vars = { ...defaults, ...given };
  const fill = (v: any): any => {
    if (typeof v === "string") {
      const whole = v.match(/^\[\[(\w+)\]\]$/);
      if (whole && whole[1] in vars) return vars[whole[1]];
      return v.replace(/\[\[(\w+)\]\]/g, (m, k) => (k in vars ? String(vars[k]) : m));
    }
    if (Array.isArray(v)) return v.map(fill);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)]));
    return v;
  };
  return fill(t.card);
}

function useCondition(conds: any[] | undefined): boolean {
  const states = useStore((s) => s.states);
  if (!conds?.length) return true;
  const test = (c: any): boolean => {
    if (c.condition === "and") return (c.conditions || []).every(test);
    if (c.condition === "or") return (c.conditions || []).some(test);
    if (c.condition === "not") return !(c.conditions || []).some(test);
    if (c.condition === "screen" || c.condition === "user") return true;
    const st = states[c.entity]?.state;
    if (c.condition === "numeric_state") { const n = Number(st); return !isNaN(n) && (c.above == null || n > c.above) && (c.below == null || n < c.below); }
    if (c.state != null) return [c.state].flat().map(String).includes(String(st));
    if (c.state_not != null) return ![c.state_not].flat().map(String).includes(String(st));
    return true;
  };
  return conds.every(test);
}

function Shell({ title, icon, children, pad = true, className }: { title?: string; icon?: string; children: ReactNode; pad?: boolean; className?: string }) {
  return (
    <div className={clsx("card overflow-hidden", pad && "p-4", className)}>
      {title && <p className={clsx("display mb-2 flex items-center gap-2 text-[16px] font-semibold", !pad && "px-4 pt-4")}>{icon && <Icon name={icon} className="text-muted" />}{title}</p>}
      {children}
    </div>
  );
}

function Gauge({ card }: { card: Card }) {
  const e = useEntity(card.entity);
  const v = Number(e?.state), min = card.min ?? 0, max = card.max ?? 100;
  const frac = isNaN(v) ? 0 : Math.max(0, Math.min(1, (v - min) / (max - min)));
  const sev = card.severity, color = sev ? (v >= (sev.red ?? Infinity) ? "var(--bad)" : v >= (sev.yellow ?? Infinity) ? "var(--warn)" : "var(--good)") : "var(--accent)";
  const R = 52, C = Math.PI * R;
  return (
    <button type="button" className="card flex w-full flex-col items-center px-3 pb-3 pt-4" onClick={() => useStore.getState().openMoreInfo(card.entity)}>
      <svg viewBox="0 0 120 68" className="w-full max-w-[190px]" role="img" aria-label={`${nameOf(e, card.entity)} ${stateText(e)}`}>
        <path d="M8 62a52 52 0 0 1 104 0" fill="none" stroke="var(--raised)" strokeWidth="11" strokeLinecap="round" />
        <path d="M8 62a52 52 0 0 1 104 0" fill="none" stroke={color} strokeWidth="11" strokeLinecap="round" strokeDasharray={`${C * frac} ${C}`} style={{ transition: "stroke-dasharray .4s" }} />
        <text x="60" y="58" textAnchor="middle" className="display num" fontSize="22" fontWeight="600" fill="var(--ink)">{isNaN(v) ? "–" : stateText(e)}</text>
      </svg>
      <span className="mt-1 truncate text-[13.5px] text-muted">{cardName(card) || nameOf(e, card.entity)}</span>
    </button>
  );
}

function Markdown({ card }: { card: Card }) {
  const [text, setText] = useState<string>(card.content?.includes("{") ? "" : card.content || "");
  useEffect(() => { if (!card.content?.includes("{")) return; return subscribe<any>({ type: "render_template", template: card.content }, (m) => m?.result != null && setText(String(m.result))); }, [card.content]);
  const inline = (s: string) => s.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/).map((p, i) => {
    if (p.startsWith("**")) return <strong key={i}>{p.slice(2, -2)}</strong>;
    const l = p.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    return l ? <a key={i} href={l[2]} className="font-semibold text-accent" target="_blank" rel="noreferrer">{l[1]}</a> : p;
  });
  return (
    <Shell title={card.title}>
      <div className="space-y-1.5 text-[14.5px]">{text.split("\n").map((line, i) => {
        const h = line.match(/^(#{1,4})\s+(.*)/);
        if (h) return <p key={i} className="display text-[17px] font-semibold">{inline(h[2])}</p>;
        if (/^\s*[-*]\s+/.test(line)) return <p key={i} className="pl-4 -indent-3">• {inline(line.replace(/^\s*[-*]\s+/, ""))}</p>;
        return line.trim() ? <p key={i}>{inline(line)}</p> : null;
      })}</div>
    </Shell>
  );
}

function LogbookCard({ card }: { card: Card }) {
  const ids: string[] = card.entities || (card.target?.entity_id ? [card.target.entity_id].flat() : []);
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => { ws<any[]>({ type: "logbook/get_events", start_time: new Date(Date.now() - (card.hours_to_show ?? 24) * 3600e3).toISOString(), ...(ids.length ? { entity_ids: ids } : {}) }).then((r) => setRows((r || []).slice(-30).reverse())).catch(() => setRows([])); }, [ids.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Shell title={card.title || "Activity"}><ul className="text-[13.5px]">{(rows || []).map((r, i) => <li key={i} className="flex justify-between gap-3 border-b border-line py-1.5 last:border-0"><span className="min-w-0 truncate"><b className="font-semibold">{r.name}</b> {r.message || (r.state ? titleCase(r.state).toLowerCase() : "")}</span><span className="num flex-none text-faint">{relTime(r.when * 1000)}</span></li>)}</ul>{rows && !rows.length && <p className="text-muted">Nothing happened in this period.</p>}</Shell>;
}

/** Entities and devices mentioned anywhere in a card's config, for cards this app cannot draw itself. */
function referenced(card: Card): string[] {
  const { states, registry, devices } = useStore.getState();
  const found = new Set<string>();
  const walk = (v: any, key?: string) => {
    if (typeof v === "string") {
      if (states[v]) found.add(v);
      else if (devices[v]) Object.values(registry).filter((r) => r.device_id === v && isPrimary(r.entity_id) && states[r.entity_id]).slice(0, 10).forEach((r) => found.add(r.entity_id));
    } else if (Array.isArray(v)) v.forEach((x) => walk(x));
    else if (v && typeof v === "object") Object.entries(v).forEach(([k, x]) => k !== "init" && walk(x, k));
  };
  walk(card);
  return [...found];
}

function Unsupported({ card }: { card: Card }) {
  const ids = useMemo(() => referenced(card), [card]);
  const label = String(card.type).replace(/^custom:/, "");
  return (
    <Shell title={card.title || card.header || card.subtitle || undefined}>
      {ids.length ? <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))" }}>{ids.map((id) => <AutoTile key={id} id={id} />)}</div> : null}
      <p className={clsx("text-[12.5px] text-faint", ids.length > 0 && "mt-3")}>Showing the entities behind this “{label}” card. Its custom drawing only runs inside Home Assistant.</p>
    </Shell>
  );
}

export function AutoTile({ id, name, icon, prefix }: { id: string; name?: string; icon?: string; prefix?: string }) {
  const d = domainOf(id);
  if (d === "camera") return <CameraTile id={id} name={name} />;
  if (READING.has(d)) return <ReadingTile id={id} name={name} prefix={prefix} />;
  return <Tile id={id} name={name} icon={icon} prefix={prefix} />;
}

export function LovelaceCard({ card: raw, templates }: { card: Card; templates?: Record<string, any> }) {
  let card = raw;
  if (card.type === "custom:streamline-card" || card.type === "custom:decluttering-card") card = expandTemplate(card, templates) || card;
  const visible = useCondition(card.visibility);
  const condOk = useCondition(card.type === "conditional" ? card.conditions : undefined);
  const states = useStore((s) => (card.type === "entity-filter" ? s.states : null));
  if (!visible) return null;
  const type = String(card.type || "entities");
  const e1 = entId(card.entity) || card.entity;
  const sub = (c: Card, i: number) => <LovelaceCard key={i} card={c} templates={templates} />;

  switch (type) {
    case "heading": return (
      <div className="flex items-center gap-2 pb-0.5 pt-2">
        {card.icon && <Icon name={card.icon} className="text-[19px] text-muted" />}
        <h3 className={clsx("display font-semibold", card.heading_style === "subtitle" ? "text-[14.5px] text-muted" : "text-[18px]")}>{card.heading}</h3>
        <div className="ml-auto flex gap-2">{(card.badges || []).map((b: any, i: number) => entId(b) && <Badge key={i} id={entId(b)!} />)}</div>
      </div>);
    case "tile": case "entity": case "button": case "light": case "humidifier": case "custom:mushroom-entity-card": case "custom:mushroom-light-card": case "custom:button-card": case "custom:mushroom-template-card":
      if (!e1) return <Unsupported card={card} />;
      return <AutoTile id={e1} name={cardName(card)} icon={card.icon} />;
    case "sensor": case "statistic": return <SensorCard card={card} />;
    case "gauge": return <Gauge card={card} />;
    case "entities": return (
      <Shell title={card.title} icon={card.icon}>
        {(card.entities || []).map((r: any, i: number) => {
          if (typeof r === "object" && r.type === "section") return <p key={i} className="mt-2 border-t border-line pt-2 text-[13px] font-semibold text-muted">{r.label}</p>;
          if (typeof r === "object" && r.type === "divider") return <hr key={i} className="my-1 border-line" />;
          const id = entId(r);
          return id ? <EntityRow key={i} id={id} name={typeof r === "object" && typeof r.name === "string" ? r.name : undefined} icon={typeof r === "object" ? r.icon : undefined} /> : null;
        })}
      </Shell>);
    case "glance": return (
      <Shell title={card.title}>
        <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${card.columns || Math.min(5, (card.entities || []).length || 1)}, minmax(0, 1fr))` }}>
          {(card.entities || []).map((r: any, i: number) => entId(r) && <GlanceItem key={i} id={entId(r)!} name={typeof r === "object" ? r.name : undefined} />)}
        </div>
      </Shell>);
    case "history-graph": case "statistics-graph": case "custom:mini-graph-card": {
      const ents = (card.entities || []).map((r: any) => ({ id: entId(r), name: typeof r === "object" ? r.name : undefined })).filter((r: any) => r.id);
      return <Shell title={card.title || card.name}><HistoryChart ids={ents.map((r: any) => r.id)} hours={Number(card.hours_to_show) || (card.days_to_show ? card.days_to_show * 24 : 24)} height={150} names={Object.fromEntries(ents.filter((r: any) => r.name).map((r: any) => [r.id, r.name]))} /></Shell>;
    }
    case "thermostat": case "alarm-panel": case "custom:mushroom-climate-card": return <ControlCard id={e1} name={cardName(card)} />;
    case "media-control": case "custom:mushroom-media-player-card": return <MediaCard id={e1} />;
    case "weather-forecast": return <WeatherCard card={card} />;
    case "todo-list": case "shopping-list": return <Shell title={card.title || nameOf(useStore.getState().states[e1], "To-do")}>{e1 ? <Todo id={e1} /> : <p className="text-muted">No list chosen.</p>}</Shell>;
    case "picture-entity": case "picture-glance": case "area": {
      const cam = card.camera_image || e1;
      if (type === "area") return <AreaCard areaId={card.area} />;
      return cam ? <CameraTile id={cam} name={cardName(card)} /> : card.image ? <img src={url(card.image)} alt="" className="card w-full" /> : <Unsupported card={card} />;
    }
    case "picture": return <img src={url(card.image)} alt={card.alt_text || ""} className="card w-full" />;
    case "custom:advanced-camera-card": case "custom:frigate-card": case "custom:webrtc-camera": {
      const cams: string[] = (card.cameras || []).map((c: any) => c.camera_entity).filter(Boolean).concat(card.entity ? [card.entity] : []);
      return cams.length ? <div className="grid gap-2">{cams.map((c) => <CameraTile key={c} id={c} live />)}</div> : <Unsupported card={card} />;
    }
    case "markdown": return <Markdown card={card} />;
    case "logbook": return <LogbookCard card={card} />;
    case "iframe": return <iframe src={card.url} title={card.title || "Embedded page"} className="card w-full" style={{ aspectRatio: card.aspect_ratio ? String(card.aspect_ratio).replace("%", "/100").replace(":", "/") : "16/10" }} />;
    case "vertical-stack": return <div className="grid gap-2">{card.title && <h3 className="display text-[17px] font-semibold">{card.title}</h3>}{(card.cards || []).map(sub)}</div>;
    case "horizontal-stack": return <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${(card.cards || []).length || 1}, minmax(0, 1fr))` }}>{(card.cards || []).map(sub)}</div>;
    case "grid": return <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${card.columns || 3}, minmax(0, 1fr))` }}>{(card.cards || []).map(sub)}</div>;
    case "conditional": return condOk && card.card ? <LovelaceCard card={card.card} templates={templates} /> : null;
    case "entity-filter": {
      const want = (card.state_filter || []).map((f: any) => (typeof f === "object" ? f.value ?? f.state : f)).map(String);
      const ids = (card.entities || []).map(entId).filter((id: string) => id && states?.[id] && (!want.length || want.includes(states[id].state)));
      if (!ids.length && card.show_empty === false) return null;
      return <Shell title={card.card?.title}>{ids.map((id: string) => <EntityRow key={id} id={id} />)}{!ids.length && <p className="text-muted">Nothing matches right now.</p>}</Shell>;
    }
    default: return <Unsupported card={card} />;
  }
}

function Badge({ id }: { id: string }) {
  const e = useEntity(id);
  if (!e) return null;
  return <button type="button" className="chip" style={isActive(e) ? ({ color: activeColor(e), borderColor: `color-mix(in srgb, ${activeColor(e)} 45%, var(--line))` } as CSSProperties) : undefined} onClick={() => useStore.getState().openMoreInfo(id)}><Icon name={iconOf(e)} />{stateText(e)}</button>;
}
function GlanceItem({ id, name }: { id: string; name?: string }) {
  const e = useEntity(id);
  if (!e) return null;
  return <button type="button" className="flex flex-col items-center gap-0.5 rounded-xl px-1 py-2 text-center hover:bg-raised" onClick={() => useStore.getState().openMoreInfo(id)}>
    <span className="w-full truncate text-[12.5px] text-muted">{name || nameOf(e)}</span>
    <Icon name={iconOf(e)} className="text-[24px]" style={{ color: isActive(e) ? activeColor(e) : "var(--faint)" }} />
    <span className="num w-full truncate text-[13px] font-semibold">{stateText(e)}</span>
  </button>;
}
function SensorCard({ card }: { card: Card }) {
  const e = useEntity(card.entity);
  if (!e) return <AutoTile id={card.entity} />;
  const txt = stateText(e), unit = card.unit ?? e.attributes.unit_of_measurement ?? "";
  return (
    <button type="button" className="card block w-full min-w-0 overflow-hidden text-left" onClick={() => useStore.getState().openMoreInfo(card.entity)}>
      <div className="flex items-start justify-between gap-2 px-4 pt-3"><span className="min-w-0 truncate text-[13.5px] text-muted">{cardName(card) || nameOf(e)}</span><Icon name={iconOf(e, card.icon)} className="text-[19px] text-faint" /></div>
      <p className="num display px-4 text-[28px] font-semibold leading-tight">{isNaN(Number(e.state)) ? txt : <>{txt.replace(/\s?[^\d.,\-–]+$/, "")}<span className="ml-1 font-sans text-[14px] font-medium text-muted">{unit}</span></>}</p>
      {card.graph === "line" ? <div className="mt-1"><HistoryChart ids={[card.entity]} hours={card.hours_to_show || 24} compact /></div> : <div className="h-3" />}
    </button>
  );
}
function ControlCard({ id, name }: { id: string; name?: string }) {
  const e = useEntity(id);
  if (!e) return <AutoTile id={id} />;
  return <Shell title={name || nameOf(e)}><Controls e={e} /></Shell>;
}
function MediaCard({ id }: { id: string }) {
  const e = useEntity(id);
  if (!e) return <AutoTile id={id} />;
  return <Shell><p className="mb-2 flex items-center justify-between text-[13.5px] text-muted"><span>{nameOf(e)}</span><button type="button" className="btn btn-ghost btn-icon h-7 w-7" aria-label="Details" onClick={() => useStore.getState().openMoreInfo(id)}><Icon name="dots-vertical" /></button></p><Media e={e} compact /></Shell>;
}
function WeatherCard({ card }: { card: Card }) {
  const e = useEntity(card.entity);
  if (!e) return <AutoTile id={card.entity} />;
  return (
    <Shell>
      <button type="button" className="flex w-full items-center gap-4 text-left" onClick={() => useStore.getState().openMoreInfo(card.entity)}>
        <Icon name={iconOf(e)} className="text-[46px] text-cool" />
        <div className="flex-1"><p className="display text-[18px] font-semibold leading-tight">{stateText(e).split(",")[0]}</p><p className="text-[13.5px] text-muted">{cardName(card) || nameOf(e)}</p></div>
        <p className="num display text-[38px] font-semibold">{e.attributes.temperature != null ? Math.round(e.attributes.temperature) : "–"}°</p>
      </button>
      {card.show_forecast !== false && <div className="mt-2 border-t border-line pt-2"><Forecast id={card.entity} days={5} /></div>}
    </Shell>
  );
}
function AreaCard({ areaId }: { areaId: string }) {
  const area = useStore((s) => s.areas.find((a) => a.area_id === areaId));
  if (!area) return null;
  return <a href={`#/room/${areaId}`} className="card flex items-center gap-3 p-4"><Icon name={area.icon || "floor-plan"} className="text-[24px] text-muted" /><span className="display text-[17px] font-semibold">{area.name}</span><Icon name="chevron-right" className="ml-auto text-muted" /></a>;
}

const SPAN: Record<string, number> = { heading: 12, tile: 6, button: 6, sensor: 6, gauge: 6, entity: 6, light: 6, statistic: 6, humidifier: 6 };
const spanOf = (c: Card) => { const g = c.grid_options?.columns ?? c.layout_options?.grid_columns; if (g === "full") return 12; if (typeof g === "number") return Math.min(12, g <= 4 && c.layout_options ? g * 3 : g); return SPAN[String(c.type)] ?? 12; };

function View({ view, templates }: { view: any; templates?: Record<string, any> }) {
  const badges = (view.badges || []).map(entId).filter(Boolean) as string[];
  const head = badges.length ? <div className="mb-4 flex flex-wrap gap-2">{badges.map((b) => <Badge key={b} id={b} />)}</div> : null;
  if (view.sections) {
    return (
      <>{head}
        <div className="grid items-start gap-x-6 gap-y-8" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))" }}>
          {view.sections.map((sec: any, i: number) => (
            <SectionGrid key={i} sec={sec} templates={templates} />
          ))}
        </div></>
    );
  }
  const cards: Card[] = view.cards || [];
  if (view.type === "panel" && cards[0]) return <>{head}<LovelaceCard card={cards[0]} templates={templates} /></>;
  return <>{head}<div className="gap-4 [column-width:340px]">{cards.map((c, i) => <div key={i} className="mb-4 break-inside-avoid"><LovelaceCard card={c} templates={templates} /></div>)}</div></>;
}
function SectionGrid({ sec, templates }: { sec: any; templates?: Record<string, any> }) {
  const visible = useCondition(sec.visibility);
  if (!visible) return null;
  const span = Math.min(4, sec.column_span || 1);
  return (
    <div className="grid grid-cols-12 items-start gap-2" style={span > 1 ? { gridColumn: `span ${span} / span ${span}` } : undefined}>
      {sec.title && <h3 className="display col-span-12 text-[18px] font-semibold">{sec.title}</h3>}
      {(sec.cards || []).map((c: Card, j: number) => <div key={j} className="min-w-0" style={{ gridColumn: `span ${spanOf(c)} / span ${spanOf(c)}` }}><LovelaceCard card={c} templates={templates} /></div>)}
    </div>
  );
}

export function Dashboard({ urlPath }: { urlPath: string | null }) {
  const [config, setConfig] = useState<any | null | "missing">(null);
  const [tab, setTab] = useState(0);
  const dash = useStore((s) => s.dashboards.find((d) => d.url_path === urlPath));
  const hassUrl = useStore((s) => s.hassUrl);
  useEffect(() => { setConfig(null); setTab(0); ws<any>({ type: "lovelace/config", url_path: urlPath, force: false }).then((c) => setConfig(c || "missing")).catch(() => setConfig("missing")); }, [urlPath]);
  const title = dash?.title || "Overview";
  const header = (extra?: ReactNode) => (
    <header className="mb-6">
      <h1 className="display text-[34px] font-semibold leading-tight">{title}</h1>
      {extra}
    </header>
  );
  if (config === null) return <>{header()}<div className="card h-40 animate-pulse" /></>;
  if (config === "missing" || config.strategy) return <>{header()}<Empty icon="view-dashboard-outline" title="This dashboard is generated by Home Assistant">It has no saved layout to read. The Home and room pages here cover the same entities, grouped by room.</Empty></>;
  const views: any[] = (config.views || []).filter((v: any) => !v.subview);
  const view = views[Math.min(tab, views.length - 1)];
  return (
    <>
      {header(views.length > 1 && <div className="mt-3 flex flex-wrap gap-1.5">{views.map((v, i) => <button key={i} type="button" className="chip" data-on={i === tab} onClick={() => setTab(i)}>{v.icon && <Icon name={v.icon} />}{v.title || `View ${i + 1}`}</button>)}</div>)}
      {view ? <View view={view} templates={config.streamline_templates || config.decluttering_templates} /> : <Empty icon="view-dashboard-outline" title="This dashboard has no views" />}
      <p className="mt-10 text-[13px] text-faint">Layout read from your “{title}” dashboard. <a className="font-semibold text-muted hover:text-ink" href={`${hassUrl}/${urlPath || "lovelace"}`} target="_blank" rel="noreferrer">Edit it in Home Assistant</a></p>
    </>
  );
}
