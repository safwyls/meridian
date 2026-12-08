import { useEffect, useMemo, useState } from "react";
import { areaOfEntity, domainOf, isPrimary, nameOf, titleCase, UNAVAILABLE } from "../lib/entity";
import { isSegment } from "../lib/devices";
import { useStore } from "../lib/store";
import { EntityRow } from "../components/Row";
import { Empty, Icon, Select, Switch } from "../components/ui";

const PAGE = 80;
export function Everything({ args }: { args: string[] }) {
  const states = useStore((s) => s.states), areas = useStore((s) => s.areas), registry = useStore((s) => s.registry), hidden = useStore((s) => s.prefs.hidden);
  const preRoom = args[0] === "room" ? args[1] : null, preDomain = args[0] && args[0] !== "room" ? args[0] : null;
  const [q, setQ] = useState(""), [domain, setDomain] = useState<string | null>(preDomain), [room, setRoom] = useState<string>(preRoom || "any"), [all, setAll] = useState(!!preRoom), [limit, setLimit] = useState(PAGE);
  useEffect(() => { setDomain(preDomain); setRoom(preRoom || "any"); if (preRoom) setAll(true); }, [preRoom, preDomain]);
  const idsKey = Object.keys(states).length;
  const SERVICE = /(request platform api|ip address|serial number|firmware|uptime|rssi|wi-?fi signal|signal level|mac address)/i;
  const dead = (id: string) => Number(UNAVAILABLE.has(states[id].state) && !/^(button|scene|input_button|event)\./.test(id));
  const base = useMemo(() => Object.keys(states).filter((id) => (all ? true : isPrimary(id) && !isSegment(id) && !SERVICE.test(nameOf(states[id])))).sort((a, b) => dead(a) - dead(b) || nameOf(states[a]).localeCompare(nameOf(states[b]))), [idsKey, all, registry, hidden]); // eslint-disable-line react-hooks/exhaustive-deps
  const areaName = useMemo(() => Object.fromEntries(areas.map((a) => [a.area_id, a.name])), [areas]);
  const inRoom = useMemo(() => base.filter((id) => room === "any" || (areaOfEntity(id) || "_none") === room), [base, room, registry]); // eslint-disable-line react-hooks/exhaustive-deps
  const matches = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    return inRoom.filter((id) => (!domain || domainOf(id) === domain) && (!terms.length || terms.every((t) => `${id} ${nameOf(states[id])} ${areaName[areaOfEntity(id) || ""] || ""}`.toLowerCase().includes(t))));
  }, [inRoom, q, domain, areaName]); // eslint-disable-line react-hooks/exhaustive-deps
  const domains = useMemo(() => { const c: Record<string, number> = {}; inRoom.forEach((id) => (c[domainOf(id)] = (c[domainOf(id)] || 0) + 1)); return Object.entries(c).sort((a, b) => b[1] - a[1]); }, [inRoom]);
  const shown = matches.slice(0, limit), half = Math.ceil(shown.length / 2);
  const row = (id: string) => <EntityRow key={id} id={id} secondary={[room === "any" ? areaName[areaOfEntity(id) || ""] : null, id].filter(Boolean).join(", ")} />;

  return (
    <>
      <header className="mb-4 flex flex-wrap items-end gap-x-4 gap-y-2">
        <div className="mr-auto"><h1 className="display text-[30px] font-semibold leading-tight">Everything</h1><p className="text-[13.5px] text-muted">{matches.length.toLocaleString()} of {base.length.toLocaleString()} entities</p></div>
        <label className="relative w-full sm:w-[320px]"><Icon name="magnify" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-faint" />
          <input className="input h-10 w-full pl-9" placeholder="Search by name, room or entity id" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} aria-label="Search entities" /></label>
        <Select label="Room" value={room} options={[{ value: "any", label: "Any room" }, ...areas.map((a) => ({ value: a.area_id, label: a.name })), { value: "_none", label: "Not in a room" }]} onChange={(v) => { setRoom(v); setLimit(PAGE); }} className="h-10 w-[170px]" />
        <label className="flex h-10 items-center gap-2 text-[13.5px] text-muted"><Switch checked={all} onChange={setAll} label="Include hidden, diagnostic and service entities" />Hidden and service entities</label>
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="Entity type" className="flex gap-1.5 no-bar overflow-x-auto pb-1 lg:sticky lg:top-6 lg:max-h-[calc(100vh-170px)] lg:flex-col lg:gap-0.5 lg:overflow-y-auto lg:pb-0">
          {[["", "All types", inRoom.length] as const, ...domains.map(([d, n]) => [d, titleCase(d), n] as const)].map(([d, label, n]) => {
            const active = (domain || "") === d;
            return <button key={d} type="button" onClick={() => { setDomain(d || null); setLimit(PAGE); }} className={`flex h-8 flex-none items-center justify-between gap-3 rounded-lg px-2.5 text-[13.5px] max-lg:border max-lg:border-line ${active ? "bg-raised font-semibold text-ink" : "text-muted hover:bg-raised/60"}`}><span className="truncate">{label}</span><span className="num text-[12.5px] text-faint">{n}</span></button>;
          })}
        </nav>
        <div>
          {shown.length ? <div className="card grid gap-x-6 px-3 py-1 xl:grid-cols-2"><div>{shown.slice(0, half).map(row)}</div><div>{shown.slice(half).map(row)}</div></div>
            : <Empty icon="magnify-close" title="No entity matches">Try a shorter search, another type or room, or turn on “Hidden and diagnostic”.</Empty>}
          {matches.length > limit && <button type="button" className="btn mx-auto mt-4 flex" onClick={() => setLimit(limit + 200)}>Show {Math.min(200, matches.length - limit)} more</button>}
        </div>
      </div>
    </>
  );
}
