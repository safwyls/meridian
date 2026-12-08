import { useEffect, useMemo, useState } from "react";
import { ws } from "../lib/ha";
import { areaOfEntity, iconOf, titleCase } from "../lib/entity";
import { useStore } from "../lib/store";
import { Panel } from "../components/panels";
import { Empty, Icon } from "../components/ui";

type Ev = { when: number; name?: string; entity_id?: string; message?: string; state?: string };
const say = (r: Ev) => {
  if (r.message) return r.message;
  const s = String(r.state ?? "");
  if (/^\d{4}-\d\d-\d\dT/.test(s)) return r.entity_id?.startsWith("scene.") ? "was activated" : "was triggered";
  if (s === "unavailable") return "stopped responding";
  if (s === "unknown" || !s) return "changed";
  return `changed to ${titleCase(s).toLowerCase()}`;
};

export function Activity() {
  const [rows, setRows] = useState<Ev[] | null>(null);
  const [hours, setHours] = useState(6), [q, setQ] = useState(""), [only, setOnly] = useState<string | null>(null);
  const states = useStore.getState().states, areas = useStore((s) => s.areas);
  useEffect(() => { setRows(null); ws<Ev[]>({ type: "logbook/get_events", start_time: new Date(Date.now() - hours * 3600e3).toISOString() }).then((r) => setRows([...(r || [])].reverse())).catch(() => setRows([])); }, [hours]);
  const filtered = useMemo(() => { const t = q.toLowerCase(); return (rows || []).filter((r) => (!only || r.entity_id === only) && (!t || `${r.name} ${r.entity_id} ${r.message} ${r.state}`.toLowerCase().includes(t))); }, [rows, q, only]);
  // Fold a run of changes from the same thing into one line, so a chatty sensor cannot bury everything else.
  const grouped = useMemo(() => { const out: (Ev & { n: number; first: string })[] = []; for (const r of filtered) { const last = out[out.length - 1]; if (last && r.entity_id && last.entity_id === r.entity_id && !only) { last.n++; last.first = say(r); } else out.push({ ...r, n: 1, first: say(r) }); } return out.slice(0, 300); }, [filtered, only]);
  const busiest = useMemo(() => { const c = new Map<string, { n: number; name: string }>(); for (const r of rows || []) if (r.entity_id) { const x = c.get(r.entity_id) || { n: 0, name: r.name || r.entity_id }; x.n++; c.set(r.entity_id, x); } return [...c.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 10); }, [rows]);
  const byRoom = useMemo(() => { const c: Record<string, number> = {}; for (const r of rows || []) { const a = r.entity_id ? areaOfEntity(r.entity_id) : null; if (a) c[a] = (c[a] || 0) + 1; } return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 6); }, [rows]);
  const max = busiest[0]?.[1].n || 1, maxRoom = byRoom[0]?.[1] || 1;
  let lastDay = "";

  return (
    <>
      <header className="mb-4 flex flex-wrap items-end gap-x-4 gap-y-2">
        <div className="mr-auto"><h1 className="display text-[30px] font-semibold leading-tight">Activity</h1><p className="text-[13.5px] text-muted">{rows ? `${rows.length.toLocaleString()} changes, newest first` : "Loading"}</p></div>
        <label className="relative w-full sm:w-[280px]"><Icon name="magnify" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-faint" /><input className="input h-10 w-full pl-9" placeholder="Filter by name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter activity" /></label>
        <div className="flex gap-1.5">{[[1, "Hour"], [6, "6 hours"], [24, "Day"], [72, "3 days"]].map(([h, l]) => <button key={h} type="button" className="chip h-10" data-on={hours === h} onClick={() => setHours(h as number)}>{l}</button>)}</div>
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          {only && <button type="button" className="chip mb-2" data-on="true" onClick={() => setOnly(null)}>Only {busiest.find((b) => b[0] === only)?.[1].name || only}<Icon name="close" /></button>}
          {rows === null ? <div className="card h-64 animate-pulse" /> : !grouped.length ? <Empty icon="history" title="Nothing recorded">No changes match in this period.</Empty> : (
            <ul className="card px-4 py-1">
              {grouped.map((r, i) => {
                const d = new Date(r.when * 1000), day = d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
                const head = day !== lastDay; lastDay = day;
                return (
                  <li key={i}>
                    {head && <p className="display border-b border-line pb-1 pt-2.5 text-[13.5px] font-semibold text-muted">{day}</p>}
                    <button type="button" disabled={!r.entity_id} onClick={() => r.entity_id && useStore.getState().openMoreInfo(r.entity_id)} className="flex min-h-[38px] w-full items-center gap-3 border-b border-line py-1 text-left last:border-0">
                      <span className="num w-[62px] flex-none text-[12.5px] text-faint">{d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
                      <Icon name={r.entity_id && states[r.entity_id] ? iconOf(states[r.entity_id]) : "information-outline"} className="text-[17px] text-faint" />
                      <span className="min-w-0 flex-1 truncate text-[14px]"><b className="font-semibold">{r.name || r.entity_id}</b> <span className="text-muted">{r.n > 1 ? `changed ${r.n} times, last ${say(r).replace(/^changed to /, "to ")}` : say(r)}</span></span>
                    </button>
                  </li>);
              })}
            </ul>)}
          {filtered.length > 300 && grouped.length >= 300 && <p className="mt-3 text-center text-[13px] text-muted">Showing the latest 300 lines. Filter by name or pick a shorter period to see further back.</p>}
        </div>
        <div className="lg:sticky lg:top-6">
          <Panel title="Most active" icon="pulse">
            {busiest.length ? busiest.map(([id, x]) => (
              <button key={id} type="button" onClick={() => setOnly(only === id ? null : id)} className="relative mb-1 flex h-8 w-full items-center overflow-hidden rounded-lg px-2 text-left text-[13.5px] last:mb-0">
                <span className="absolute inset-y-0 left-0 rounded-lg" style={{ width: `${(x.n / max) * 100}%`, background: only === id ? "color-mix(in srgb, var(--accent) 40%, transparent)" : "var(--raised)" }} />
                <span className="relative min-w-0 flex-1 truncate">{x.name}</span><span className="num relative text-muted">{x.n}</span>
              </button>)) : <p className="text-[13.5px] text-muted">Nothing yet.</p>}
          </Panel>
          {byRoom.length > 0 && <Panel title="By room" icon="floor-plan">{byRoom.map(([a, n]) => (
            <a key={a} href={`#/room/${a}`} className="relative mb-1 flex h-8 items-center overflow-hidden rounded-lg px-2 text-[13.5px] last:mb-0"><span className="absolute inset-y-0 left-0 rounded-lg bg-raised" style={{ width: `${(n / maxRoom) * 100}%` }} /><span className="relative flex-1 truncate">{areas.find((x) => x.area_id === a)?.name || a}</span><span className="num relative text-muted">{n}</span></a>))}</Panel>}
        </div>
      </div>
    </>
  );
}
