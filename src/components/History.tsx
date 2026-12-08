import { useEffect, useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ws } from "../lib/ha";
import { nameOf, stateText, titleCase } from "../lib/entity";
import { useStore } from "../lib/store";

type Point = { t: number; s: string };
const cache = new Map<string, { at: number; data: Record<string, Point[]> }>();

export function useHistory(ids: string[], hours: number): Record<string, Point[]> | null {
  const key = `${ids.join(",")}|${hours}`;
  const [data, setData] = useState<Record<string, Point[]> | null>(cache.get(key)?.data ?? null);
  useEffect(() => {
    let dead = false;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < 60000) { setData(hit.data); return; }
    setData(hit?.data ?? null);
    if (!ids.length) return;
    ws<Record<string, any[]>>({ type: "history/history_during_period", start_time: new Date(Date.now() - hours * 3600e3).toISOString(), end_time: new Date().toISOString(), entity_ids: ids, minimal_response: true, no_attributes: true, significant_changes_only: false })
      .then((res) => {
        const out: Record<string, Point[]> = {};
        for (const id of ids) out[id] = (res?.[id] || []).map((p) => ({ t: (p.lu ?? p.lc ?? Date.parse(p.last_changed) / 1000) * 1000, s: p.s ?? p.state }));
        cache.set(key, { at: Date.now(), data: out });
        if (!dead) setData(out);
      }).catch(() => !dead && setData({}));
    return () => { dead = true; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return data;
}

const fmtTime = (t: number, hours: number) => new Date(t).toLocaleString(undefined, hours > 48 ? { month: "short", day: "numeric" } : { hour: "numeric", minute: "2-digit" });
const STATE_COLORS = ["var(--accent)", "var(--cool)", "var(--good)", "var(--heat)", "var(--warn)", "var(--bad)"];
const OFFISH = new Set(["off", "closed", "locked", "idle", "not_home", "unavailable", "unknown", "below_horizon", "standby", "docked", "paused"]);

function Timeline({ points, hours, label }: { points: Point[]; hours: number; label?: string }) {
  const end = Date.now(), start = end - hours * 3600e3;
  const segs = points.map((p, i) => ({ s: p.s, from: Math.max(p.t, start), to: i + 1 < points.length ? points[i + 1].t : end })).filter((s) => s.to > s.from);
  const palette = new Map<string, string>();
  const color = (s: string) => { if (OFFISH.has(s)) return "color-mix(in srgb, var(--muted) 22%, transparent)"; if (!palette.has(s)) palette.set(s, STATE_COLORS[palette.size % STATE_COLORS.length]); return palette.get(s)!; };
  return (
    <div>
      {label && <p className="mb-1 text-[13px] text-muted">{label}</p>}
      <div className="flex h-7 overflow-hidden rounded-md border border-line bg-raised">
        {segs.map((s, i) => <span key={i} title={`${titleCase(s.s)} from ${new Date(s.from).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`} style={{ width: `${((s.to - s.from) / (end - start)) * 100}%`, background: color(s.s) }} />)}
      </div>
    </div>
  );
}

export function HistoryChart({ ids, hours = 24, height = 170, names, compact }: { ids: string[]; hours?: number; height?: number; names?: Record<string, string>; compact?: boolean }) {
  const data = useHistory(ids, hours);
  const states = useStore((s) => s.states);
  const { numeric, discrete } = useMemo(() => {
    const numeric: string[] = [], discrete: string[] = [];
    for (const id of ids) {
      const pts = data?.[id] || [];
      const nums = pts.filter((p) => p.s !== "" && !isNaN(Number(p.s))).length;
      (pts.length && nums / pts.length > 0.6 ? numeric : discrete).push(id);
    }
    return { numeric, discrete };
  }, [data, ids.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return <div className="grid animate-pulse place-items-center rounded-xl bg-raised text-[13px] text-faint" style={{ height: compact ? 60 : height }}>Loading history</div>;
  if (ids.every((id) => !(data[id] || []).length)) return <p className="rounded-xl bg-raised px-3 py-4 text-center text-[13.5px] text-muted">No history recorded for this period.</p>;

  const end = Date.now(), start = end - hours * 3600e3;
  return (
    <div className="space-y-3">
      {numeric.map((id, i) => {
        const pts = (data[id] || []).filter((p) => !isNaN(Number(p.s)) && p.s !== "").map((p) => ({ t: p.t, v: Number(p.s) }));
        if (pts.length) pts.push({ t: end, v: pts[pts.length - 1].v });
        const unit = states[id]?.attributes.unit_of_measurement || "";
        const stroke = STATE_COLORS[i % STATE_COLORS.length];
        return (
          <div key={id}>
            {(ids.length > 1 || names?.[id]) && <p className="mb-1 text-[13px] text-muted">{names?.[id] || nameOf(states[id], id)}</p>}
            <div style={{ height: compact ? 60 : height }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={pts} margin={compact ? { top: 4, right: 0, bottom: 0, left: 0 } : { top: 6, right: 6, bottom: 0, left: -14 }}>
                  <defs><linearGradient id={`g-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={stroke} stopOpacity={0.32} /><stop offset="1" stopColor={stroke} stopOpacity={0} /></linearGradient></defs>
                  {!compact && <CartesianGrid stroke="var(--line)" strokeDasharray="2 4" vertical={false} />}
                  <XAxis dataKey="t" type="number" scale="time" domain={[start, end]} hide={compact} tickFormatter={(t) => fmtTime(t, hours)} tick={{ fill: "var(--faint)", fontSize: 11.5 }} tickLine={false} axisLine={{ stroke: "var(--line)" }} minTickGap={48} />
                  <YAxis hide={compact} domain={["auto", "auto"]} tick={{ fill: "var(--faint)", fontSize: 11.5 }} tickLine={false} axisLine={false} width={48} />
                  <Tooltip cursor={{ stroke: "var(--faint)" }} contentStyle={{ background: "var(--raised)", border: "1px solid var(--line)", borderRadius: 10, fontSize: 13, color: "var(--ink)" }}
                    labelFormatter={(t) => new Date(Number(t)).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })} formatter={(v) => [`${Number(v).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${unit}`, ""]} separator="" />
                  <Area type="stepAfter" dataKey="v" stroke={stroke} strokeWidth={2} fill={`url(#g-${id})`} isAnimationActive={false} dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        );
      })}
      {discrete.filter((id) => (data[id] || []).length).map((id) => <Timeline key={id} points={data[id]} hours={hours} label={ids.length > 1 || names?.[id] ? names?.[id] || nameOf(states[id], id) : undefined} />)}
      {!compact && discrete.length > 0 && (
        <div className="flex justify-between text-[11.5px] text-faint"><span>{fmtTime(start, hours)}</span><span>{discrete.length === 1 ? `now, ${stateText(states[discrete[0]]).toLowerCase()}` : "now"}</span></div>
      )}
    </div>
  );
}

const SERIES = ["var(--accent)", "var(--cool)", "var(--good)", "var(--heat)", "#b79cf5", "var(--warn)"];
/** Several numeric sensors on one set of axes, for comparing rooms. */
export function CompareChart({ ids, names, hours = 24, height = 220, unit }: { ids: string[]; names?: Record<string, string>; hours?: number; height?: number; unit?: string }) {
  const data = useHistory(ids, hours);
  const states = useStore((s) => s.states);
  const rows = useMemo(() => {
    if (!data) return null;
    const end = Date.now(), start = end - hours * 3600e3, N = 140, out: Record<string, number>[] = [];
    const cursor: Record<string, number> = {};
    for (let k = 0; k <= N; k++) {
      const t = start + ((end - start) * k) / N, row: Record<string, number> = { t };
      for (const id of ids) {
        const pts = data[id] || []; let i = cursor[id] ?? 0;
        while (i + 1 < pts.length && pts[i + 1].t <= t) i++;
        cursor[id] = i;
        const v = pts[i] && pts[i].t <= t ? Number(pts[i].s) : NaN;
        if (!isNaN(v)) row[id] = v;
      }
      out.push(row);
    }
    return out;
  }, [data, hours, ids.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!rows) return <div className="grid animate-pulse place-items-center rounded-xl bg-raised text-[13px] text-faint" style={{ height }}>Loading history</div>;
  const label = (id: string) => names?.[id] || nameOf(states[id], id);
  const u = unit ?? states[ids[0]]?.attributes.unit_of_measurement ?? "";
  return (
    <div>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={rows} margin={{ top: 6, right: 6, bottom: 0, left: -14 }}>
            <CartesianGrid stroke="var(--line)" strokeDasharray="2 4" vertical={false} />
            <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={(t) => fmtTime(t, hours)} tick={{ fill: "var(--faint)", fontSize: 11.5 }} tickLine={false} axisLine={{ stroke: "var(--line)" }} minTickGap={48} />
            <YAxis domain={["auto", "auto"]} tick={{ fill: "var(--faint)", fontSize: 11.5 }} tickLine={false} axisLine={false} width={48} />
            <Tooltip cursor={{ stroke: "var(--faint)" }} contentStyle={{ background: "var(--raised)", border: "1px solid var(--line)", borderRadius: 10, fontSize: 13, color: "var(--ink)" }}
              labelFormatter={(t) => new Date(Number(t)).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })} formatter={(v, key) => [`${Number(v).toLocaleString(undefined, { maximumFractionDigits: 1 })}${u}`, label(String(key))]} />
            {ids.map((id, i) => <Area key={id} type="stepAfter" dataKey={id} stroke={SERIES[i % SERIES.length]} strokeWidth={2} fill="none" isAnimationActive={false} dot={false} connectNulls />)}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-muted">{ids.map((id, i) => <span key={id} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: SERIES[i % SERIES.length] }} />{label(id)} <b className="num font-semibold text-ink">{stateText(states[id])}</b></span>)}</div>
    </div>
  );
}
