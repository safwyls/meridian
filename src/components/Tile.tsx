import clsx from "clsx";
import { useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from "react";
import { toast } from "sonner";
import { act, call } from "../lib/ha";
import { activeColor, domainOf, iconOf, isActive, levelOf, nameOf, shortName, stateText, tapAction, UNAVAILABLE } from "../lib/entity";
import { useEntity, useStore } from "../lib/store";
import type { HassEntity } from "../lib/types";
import { CameraView } from "./Camera";
import { Icon, useHeld } from "./ui";

export function runTap(e: HassEntity) {
  const t = tapAction(e);
  if (!t) { useStore.getState().openMoreInfo(e.entity_id); return; }
  const go = () => act(e.entity_id, t.service, {}, t.domain);
  if (t.confirm) toast(`${t.label} ${nameOf(e)}?`, { action: { label: t.label, onClick: go }, duration: 6000 });
  else go();
}

/**
 * The standard tile. Tap to toggle or run; drag sideways on anything with a level
 * (brightness, position, fan speed, volume); press and hold, or use the corner button, for details.
 */
export function Tile({ id, name, icon, prefix, className, hideState }: { id: string; name?: string; icon?: string; prefix?: string; className?: string; hideState?: boolean }) {
  const e = useEntity(id);
  const openMoreInfo = useStore((s) => s.openMoreInfo);
  const ref = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ x: number; y: number; start: number; moved: boolean; long?: number; fired?: boolean } | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const level = e ? levelOf(e) : null;
  const [heldLevel, hold, holding] = useHeld(level?.value ?? 0);

  if (!e) return (
    <div className={clsx("tile flex items-center gap-3 p-3 opacity-60", className)}>
      <span className="tile-icon"><Icon name="help-circle-outline" /></span>
      <div className="min-w-0"><p className="truncate font-semibold">{name || id}</p><p className="text-[13px] text-muted">Entity not found</p></div>
    </div>
  );

  const shownLevel = drag ?? heldLevel;
  const active = level && domainOf(id) !== "media_player" ? shownLevel > 0 : isActive(e);
  const unavailable = UNAVAILABLE.has(e.state) && !["button", "input_button", "scene"].includes(domainOf(id));
  const text = level && (drag !== null || holding) ? `${Math.round(shownLevel)}%` : stateText(e);

  const down = (ev: RPointerEvent) => {
    if (ev.button !== 0) return;
    gesture.current = { x: ev.clientX, y: ev.clientY, start: shownLevel, moved: false };
    gesture.current.long = window.setTimeout(() => { if (gesture.current && !gesture.current.moved) { gesture.current.fired = true; openMoreInfo(id); } }, 550);
  };
  const move = (ev: RPointerEvent) => {
    const g = gesture.current; if (!g) return;
    const dx = ev.clientX - g.x, dy = ev.clientY - g.y;
    if (!g.moved && Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    if (!g.moved) {
      clearTimeout(g.long);
      if (!level || Math.abs(dy) > Math.abs(dx)) { gesture.current = null; return; }
      g.moved = true; ref.current?.setPointerCapture(ev.pointerId);
    }
    const w = ref.current?.clientWidth || 200;
    setDrag(Math.max(0, Math.min(100, Math.round(g.start + (dx / w) * 100))));
  };
  const up = () => {
    const g = gesture.current; gesture.current = null; if (!g) return;
    clearTimeout(g.long);
    if (g.fired) return;
    if (g.moved && level && drag !== null) {
      const [domain, service, data] = level.set(drag);
      hold(drag); setDrag(null);
      call(domain, service, data, { entity_id: id }).catch(() => {});
    } else if (!unavailable) runTap(e); else openMoreInfo(id);
  };

  return (
    <div ref={ref} role="button" tabIndex={0} aria-label={`${nameOf(e)}, ${text}`} data-active={active && !unavailable} data-dragging={drag !== null}
      className={clsx("tile group min-h-[68px] cursor-pointer", unavailable && "opacity-55", className)}
      style={{ "--tile-color": activeColor(e) } as CSSProperties}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { clearTimeout(gesture.current?.long); gesture.current = null; setDrag(null); }}
      onContextMenu={(ev) => { ev.preventDefault(); openMoreInfo(id); }}
      onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); if (ev.shiftKey) openMoreInfo(id); else runTap(e); }
        if (level && (ev.key === "ArrowRight" || ev.key === "ArrowLeft")) { const v = Math.max(0, Math.min(100, shownLevel + (ev.key === "ArrowRight" ? 10 : -10))); const [d, s, data] = level.set(v); hold(v); call(d, s, data, { entity_id: id }).catch(() => {}); } }}>
      {level && <span className="tile-fill" style={{ width: `${shownLevel}%`, opacity: shownLevel > 0 ? 1 : 0 }} />}
      <div className="tile-body">
        <span className="tile-icon relative"><Icon name={iconOf(e, icon)} /></span>
        <div className="relative min-w-0 flex-1">
          <p className="line-clamp-2 text-[14.5px] font-semibold leading-tight">{name || shortName(e, prefix)}</p>
          {!hideState && <p className="num truncate text-[13px] leading-snug text-muted">{text}</p>}
        </div>
      </div>
      <button type="button" aria-label={`Details for ${nameOf(e)}`} className="btn btn-ghost btn-icon absolute right-1 top-1 h-7 w-7 bg-surface/70 text-[17px] text-muted opacity-0 focus-visible:opacity-100 group-hover:opacity-100 max-md:hidden"
        onPointerDown={(ev) => ev.stopPropagation()} onClick={(ev) => { ev.stopPropagation(); openMoreInfo(id); }}>
        <Icon name="dots-vertical" />
      </button>
    </div>
  );
}

/** A reading: the value is the headline, the name is the caption. */
export function ReadingTile({ id, name, prefix, className }: { id: string; name?: string; prefix?: string; className?: string }) {
  const e = useEntity(id);
  const openMoreInfo = useStore((s) => s.openMoreInfo);
  if (!e) return null;
  const num = Number(e.state), numeric = e.state !== "" && !isNaN(num) && e.attributes.device_class !== "timestamp";
  const alert = isActive(e) && domainOf(id) === "binary_sensor";
  return (
    <button type="button" onClick={() => openMoreInfo(id)} className={clsx("card flex min-h-[68px] w-full min-w-0 items-center gap-3 overflow-hidden px-3 py-2.5 text-left", UNAVAILABLE.has(e.state) && "opacity-55", className)}
      style={alert ? ({ borderColor: `color-mix(in srgb, ${activeColor(e)} 50%, var(--line))` } as CSSProperties) : undefined}>
      <Icon name={iconOf(e)} className="text-[20px]" style={{ color: alert ? activeColor(e) : "var(--faint)" }} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] text-muted">{name || shortName(e, prefix)}</p>
        <p className="num display truncate text-[19px] font-semibold leading-tight">
          {numeric ? <>{stateText(e).replace(/\s?[^\d.,\-–]+$/, "")}<span className="ml-0.5 font-sans text-[13px] font-medium text-muted">{e.attributes.unit_of_measurement}</span></> : stateText(e)}
        </p>
      </div>
    </button>
  );
}

/** Camera or image preview. See CameraView. */
export function CameraTile({ id, name, className, live }: { id: string; name?: string; className?: string; live?: boolean }) {
  return <CameraView id={id} name={name} className={className} live={live} />;
}

/** Round button for scenes, scripts and other one-shot actions. */
export function ActionButton({ id, name, icon }: { id: string; name?: string; icon?: string }) {
  const e = useEntity(id);
  const [flash, setFlash] = useState(false);
  if (!e) return null;
  return (
    <button type="button" className="group flex w-[84px] flex-none flex-col items-center gap-2 text-center" onClick={() => { runTap(e); setFlash(true); setTimeout(() => setFlash(false), 900); }}
      onContextMenu={(ev) => { ev.preventDefault(); useStore.getState().openMoreInfo(id); }}>
      <span className={clsx("grid h-[58px] w-[58px] place-items-center rounded-full border text-[25px] transition-colors", flash ? "border-accent bg-accent text-on-accent" : "border-line bg-surface text-ink group-hover:border-faint")}>
        <Icon name={flash ? "check" : iconOf(e, icon)} />
      </span>
      <span className="line-clamp-2 text-[13px] font-semibold leading-tight">{name || nameOf(e)}</span>
    </button>
  );
}
