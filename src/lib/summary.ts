import { useEffect, useMemo, useState } from "react";
import { isOffline, mediaRoles, useUnits } from "./devices";
import { useStore } from "./store";

const NUM = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
export const count = (n: number) => (NUM[n] ?? String(n)).toLowerCase();
export const join = (p: string[]) => (p.length <= 1 ? p.join("") : p.length === 2 ? p.join(" and ") : `${p.slice(0, -1).join(", ")}, and ${p[p.length - 1]}`);

/** One sentence on what the house is doing right now. Shared by Home and the idle screen. */
export function useStatusLine(): string {
  const { units, media } = useUnits();
  const states = useStore((s) => s.states);
  return useMemo(() => {
    const live = units.filter((u) => !isOffline(u, states));
    const lights = live.filter((u) => u.kind === "light" && u.primary && !u.members && u.areaId);
    const climate = live.filter((u) => u.kind === "climate"), printers = units.filter((u) => u.kind === "printer"), chargers = live.filter((u) => u.kind === "charger");
    const parts: string[] = [];
    const on = lights.filter((u) => states[u.primary!]?.state === "on").length;
    if (on) parts.push(`${count(on)} light${on === 1 ? " is" : "s are"} on`);
    const playing = media.map((g) => ({ g, r: mediaRoles(g, states) })).filter((x) => x.r.info?.state === "playing");
    if (playing.length === 1) parts.push(`${playing[0].r.info!.attributes.media_series_title || playing[0].r.info!.attributes.media_title || "something"} is playing on the ${playing[0].g.name}`);
    else if (playing.length > 1) parts.push(`${count(playing.length)} screens are playing`);
    const c = climate.map((u) => states[u.primary!]).find((e) => e && ["heating", "cooling"].includes(e.attributes.hvac_action));
    if (c) parts.push(`the ${c.attributes.hvac_action === "heating" ? "heat" : "cooling"} is running to ${c.attributes.temperature}°`);
    const printing = printers.filter((u) => states[u.parts!.status]?.state === "running");
    if (printing.length) parts.push(printing.length === 1 ? `the ${printing[0].name} is ${Math.round(Number(states[printing[0].parts!.progress]?.state) || 0)}% through a print` : `${count(printing.length)} printers are running`);
    if (chargers.some((u) => /^charging/i.test(states[u.parts!.status]?.state || ""))) parts.push("the car is charging");
    const unlocked = live.filter((u) => u.kind === "lock" && states[u.primary!]?.state === "unlocked");
    if (unlocked.length) parts.push(`${unlocked.length === 1 ? `the ${unlocked[0].name}` : `${count(unlocked.length)} locks`} ${unlocked.length === 1 ? "is" : "are"} unlocked`);
    if (!parts.length) return "Everything is off and quiet.";
    const s = join(parts.slice(0, 4)) + ".";
    return s.charAt(0).toUpperCase() + s.slice(1);
  }, [units, media, states]);
}

/** The current time, refreshed on the minute and when the page comes back into view. */
export function useMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let t: number;
    const tick = () => { setNow(new Date()); t = window.setTimeout(tick, 60000 - (Date.now() % 60000) + 50); };
    t = window.setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
    const wake = () => document.visibilityState === "visible" && setNow(new Date());
    document.addEventListener("visibilitychange", wake);
    return () => { clearTimeout(t); document.removeEventListener("visibilitychange", wake); };
  }, []);
  return now;
}
