import { useMemo } from "react";
import { useStore } from "./store";
import { useMinute } from "./summary";
import type { Bin } from "./types";

// Collection days are kept in Meridian's own settings (saved to the Home Assistant user), so they need no integration.
export const BIN_COLORS: Record<string, { label: string; hex: string }> = {
  grey: { label: "Grey", hex: "#9aa4b4" }, blue: { label: "Blue", hex: "#4f95e8" }, green: { label: "Green", hex: "#5bb974" },
  brown: { label: "Brown", hex: "#b07a4f" }, yellow: { label: "Yellow", hex: "#e6bd3d" }, red: { label: "Red", hex: "#e2685f" }, black: { label: "Black", hex: "#5d6676" },
};
export const BIN_EVERY = [1, 2, 3, 4];
const DAY = 86400000;
/** Past this hour on collection day the truck has been, so the bin counts toward its next round. */
const DONE_HOUR = 12;

export const toISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fromISO = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const dayDiff = (a: Date, b: Date) => Math.round((midnight(a).getTime() - midnight(b).getTime()) / DAY);   // rounding absorbs daylight-saving hours

/** The next collection for a bin, on or after today. `anchor` is any one known collection date; the rest follow from the interval. */
export function nextPickup(bin: Bin, now = new Date()): Date {
  const anchor = fromISO(bin.anchor), period = Math.max(1, bin.every) * 7;
  if (Number.isNaN(anchor.getTime())) return midnight(now);
  const since = dayDiff(now, anchor);
  let ahead = ((-since % period) + period) % period;                 // days from today to the next date on the cycle
  if (ahead === 0 && now.getHours() >= DONE_HOUR) ahead = period;
  const d = midnight(now); d.setDate(d.getDate() + ahead); return d;
}

export interface Pickup { bin: Bin; date: Date; days: number; when: string; hex: string }
export function whenLabel(date: Date, days: number): string {
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 7) return date.toLocaleDateString(undefined, { weekday: "long" });
  return date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}
const list = (names: string[]) => (names.length <= 1 ? names.join("") : names.length === 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/** Upcoming collections, soonest first, plus the reminder to show the evening before and the morning of. */
export function useBins() {
  const bins = useStore((s) => s.prefs.bins) ?? [];
  const now = useMinute();
  return useMemo(() => {
    const pickups: Pickup[] = bins.filter((b) => b.name && b.anchor).map((bin) => { const date = nextPickup(bin, now), days = dayDiff(date, now); return { bin, date, days, when: whenLabel(date, days), hex: (BIN_COLORS[bin.color] || BIN_COLORS.grey).hex }; })
      .sort((a, b) => a.days - b.days || a.bin.name.localeCompare(b.bin.name));
    const today = pickups.filter((p) => p.days === 0), tomorrow = pickups.filter((p) => p.days === 1);
    const due = today.length ? today : tomorrow;
    const reminder = due.length ? { today: today.length > 0, names: list(due.map((p) => p.bin.name)), pickups: due,
      text: today.length ? `${list(due.map((p) => p.bin.name))} collected today` : `${list(due.map((p) => p.bin.name))} out tonight` } : null;
    return { pickups, reminder };
  }, [bins, now]);
}
