import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { iconOf, stateText, UNAVAILABLE } from "../lib/entity";
import { isOffline, useUnits, type Unit } from "../lib/devices";
import { watchForApproach } from "../lib/approach";
import { useBins } from "../lib/bins";
import { useIdle } from "../lib/idle";
import { useMinute, useStatusLine } from "../lib/summary";
import { useStore } from "../lib/store";
import { useCharger, usePrinter } from "./panels";
import { Icon } from "./ui";

function Fact({ icon, tone, value, label, bar }: { icon: string; tone?: string; value: ReactNode; label: ReactNode; bar?: number }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Icon name={icon} className="flex-none text-[clamp(26px,3.4vw,38px)]" style={{ color: tone || "var(--faint)" }} />
      <div className="min-w-0">
        <div className="num display text-[clamp(22px,3vw,34px)] font-semibold leading-none">{value}</div>
        <div className="mt-1 truncate text-[clamp(12.5px,1.4vw,15px)] text-muted">{label}</div>
        {bar != null && <div className="mt-1.5 h-1 w-full min-w-[120px] overflow-hidden rounded-full bg-line"><div className="h-full rounded-full" style={{ width: `${bar}%`, background: tone }} /></div>}
      </div>
    </div>
  );
}
function PrinterFact({ unit }: { unit: Unit }) {
  const { running, progress, remaining, problem } = usePrinter(unit);
  if (!running && !problem) return null;
  return <Fact icon="printer-3d-nozzle" tone={problem ? "var(--bad)" : "var(--accent)"} value={problem ? "Stopped" : `${Math.round(progress)}%`} label={problem ? `${unit.name} needs a look` : `${unit.name}${remaining ? `, ${remaining} left` : ""}`} bar={problem ? undefined : progress} />;
}
function ChargerFact({ unit }: { unit: Unit }) {
  const { get, charging } = useCharger(unit);
  if (!charging) return null;
  const power = get("power");
  return <Fact icon="ev-station" tone="var(--good)" value={power && !UNAVAILABLE.has(power.state) ? stateText(power) : "On"} label="Car charging" />;
}

function Screen({ wake, glance }: { wake: () => void; glance: () => void }) {
  const now = useMinute(), line = useStatusLine(), bins = useBins();
  const { units } = useUnits();
  const states = useStore((s) => s.states);
  const ids = Object.keys(states);
  const weather = states[ids.find((i) => i.startsWith("weather.")) || ""];
  const stat = units.filter((u) => u.kind === "climate" && !isOffline(u, states)).map((u) => states[u.primary!]).find((e) => e?.attributes.current_temperature != null);
  const action = stat?.attributes.hvac_action;
  const from = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => watchForApproach(glance), [glance]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { e.preventDefault(); wake(); };
    // A mouse nudge wakes it; a touch has to be a full tap so it cannot land on whatever is underneath.
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      if (!from.current) { from.current = { x: e.clientX, y: e.clientY }; return; }
      if (Math.hypot(e.clientX - from.current.x, e.clientY - from.current.y) > 12) wake();
    };
    addEventListener("keydown", key, true); addEventListener("pointermove", move, true);
    return () => { removeEventListener("keydown", key, true); removeEventListener("pointermove", move, true); };
  }, [wake]);

  const parts = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).formatToParts(now);
  const time = parts.filter((p) => p.type !== "dayPeriod").map((p) => p.value).join("").trim(), period = parts.find((p) => p.type === "dayPeriod")?.value;
  // Nudge everything a few pixels each minute so nothing sits on the same pixels all day.
  const m = now.getHours() * 60 + now.getMinutes(), dx = ((m * 7) % 9) - 4, dy = ((m * 5) % 7) - 3;

  return createPortal(
    <div className="idle" role="button" tabIndex={0} aria-label="Meridian is idle. Tap to wake." onClick={wake}>
      <div className="idle-inner" style={{ transform: `translate(${dx * 3}px, ${dy * 3}px)` }}>
        <div>
          <time dateTime={now.toISOString()} className="num display block whitespace-nowrap font-semibold leading-[0.9] text-[min(23vw,40vh)]" style={{ letterSpacing: "-0.045em" }}>
            {time}{period && <span className="ml-[0.08em] text-[0.22em] font-medium tracking-normal text-muted">{period.toLowerCase()}</span>}
          </time>
          <p className="display mt-[2.2vh] text-[clamp(19px,2.8vw,32px)] font-medium text-muted">{now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
        </div>
        <div>
          <p className="max-w-[46ch] text-[clamp(15px,1.9vw,21px)] leading-snug text-muted">{line}</p>
          <div className="mt-[3.2vh] flex flex-wrap items-center gap-x-[clamp(24px,4.5vw,56px)] gap-y-4">
            {weather && !UNAVAILABLE.has(weather.state) && <Fact icon={iconOf(weather)} tone="var(--cool)" value={weather.attributes.temperature != null ? `${Math.round(weather.attributes.temperature)}°` : "–"} label={`Outside, ${stateText(weather).split(",")[0].toLowerCase()}`} />}
            {stat && <Fact icon="home-thermometer-outline" tone={action === "heating" ? "var(--heat)" : action === "cooling" ? "var(--cool)" : undefined} value={`${Math.round(stat.attributes.current_temperature)}°`}
              label={action === "heating" || action === "cooling" ? `Inside, ${action} to ${stat.attributes.temperature}°` : "Inside"} />}
            {bins.reminder && <Fact icon="trash-can-outline" tone="var(--accent)" value={bins.reminder.today ? "Today" : "Tonight"} label={bins.reminder.today ? `${bins.reminder.names} collected` : `${bins.reminder.names} out`} />}
            {units.filter((u) => u.kind === "printer").map((u) => <PrinterFact key={u.key} unit={u} />)}
            {units.filter((u) => u.kind === "charger" && !isOffline(u, states)).map((u) => <ChargerFact key={u.key} unit={u} />)}
          </div>
        </div>
      </div>
    </div>, document.body);
}

/** Takes over the screen with a clock and a few readings once the app has been left alone. */
export function Idle() {
  const [idle, wakeNow] = useIdle();
  const ref = useRef(wakeNow); ref.current = wakeNow;
  const wake = useCallback(() => ref.current(), []), glance = useCallback(() => ref.current(true), []);
  return idle ? <Screen wake={wake} glance={glance} /> : null;
}
