import * as RSlider from "@radix-ui/react-slider";
import * as RSwitch from "@radix-ui/react-switch";
import * as RSelect from "@radix-ui/react-select";
import * as RDialog from "@radix-ui/react-dialog";
import clsx from "clsx";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

export function Icon({ name, className, style }: { name: string; className?: string; style?: CSSProperties }) {
  return <i aria-hidden className={clsx("mdi", `mdi-${name.replace(/^mdi:/, "")}`, className)} style={style} />;
}

/**
 * Keep showing the value the person just set for a few seconds, so a slow device
 * acknowledging in steps does not make the control jump around.
 */
export function useHeld<T>(actual: T, holdMs = 4000): [T, (v: T) => void, boolean] {
  const [local, setLocal] = useState<T | undefined>(undefined);
  const until = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { if (local !== undefined && actual === local) { /* settled */ clearTimeout(timer.current); timer.current = window.setTimeout(() => setLocal(undefined), 400); } }, [actual, local]);
  const set = (v: T) => {
    setLocal(v); until.current = Date.now() + holdMs;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setLocal(undefined), holdMs);
  };
  return [local !== undefined ? local : actual, set, local !== undefined];
}

export function Slider({ value, min = 0, max = 100, step = 1, onCommit, onLive, color, label, disabled }: {
  value: number; min?: number; max?: number; step?: number; onCommit: (v: number) => void; onLive?: (v: number) => void; color?: string; label: string; disabled?: boolean;
}) {
  const [shown, hold] = useHeld(value);
  const [drag, setDrag] = useState<number | null>(null);
  return (
    <RSlider.Root className="slider-root" style={{ "--slider-color": color } as CSSProperties} value={[drag ?? shown]} min={min} max={max} step={step} disabled={disabled}
      onValueChange={([v]) => { setDrag(v); onLive?.(v); }} onValueCommit={([v]) => { setDrag(null); hold(v); onCommit(v); }}>
      <RSlider.Track className="slider-track"><RSlider.Range className="slider-range" /></RSlider.Track>
      <RSlider.Thumb className="slider-thumb" aria-label={label} />
    </RSlider.Root>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  const [shown, hold] = useHeld(checked, 3000);
  return (
    <RSwitch.Root className="switch" checked={shown} disabled={disabled} aria-label={label} onClick={(e) => e.stopPropagation()} onCheckedChange={(v) => { hold(v); onChange(v); }}>
      <RSwitch.Thumb className="switch-thumb" />
    </RSwitch.Root>
  );
}

export function Select({ value, options, onChange, label, className }: { value: string | undefined; options: (string | { value: string; label: string })[]; onChange: (v: string) => void; label: string; className?: string }) {
  const opts = options.map((o) => (typeof o === "string" ? { value: o, label: o } : o)).filter((o) => o.value !== "");
  return (
    <RSelect.Root value={value && opts.some((o) => o.value === value) ? value : undefined} onValueChange={onChange}>
      <RSelect.Trigger className={clsx("btn justify-between gap-2 min-w-0", className)} aria-label={label} onClick={(e) => e.stopPropagation()}>
        <span className="truncate"><RSelect.Value placeholder={value || "Choose"} /></span>
        <Icon name="chevron-down" className="text-muted" />
      </RSelect.Trigger>
      <RSelect.Portal>
        <RSelect.Content className="menu" position="popper" sideOffset={6}>
          <RSelect.Viewport>
            {opts.map((o) => (
              <RSelect.Item key={o.value} value={o.value} className="menu-item"><RSelect.ItemText>{o.label}</RSelect.ItemText></RSelect.Item>
            ))}
          </RSelect.Viewport>
        </RSelect.Content>
      </RSelect.Portal>
    </RSelect.Root>
  );
}

export function Sheet({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  return (
    <RDialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <RDialog.Portal>
        <RDialog.Overlay className="overlay" />
        <RDialog.Content className="sheet" onOpenAutoFocus={(e) => e.preventDefault()} style={wide ? { width: "min(760px, calc(100vw - 24px))" } : undefined} aria-describedby={undefined}>
          <RDialog.Title className="sr-only">{title}</RDialog.Title>
          {children}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export function Section({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={clsx("mt-9 first:mt-0", className)}>
      {(title || action) && (
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="display text-[19px] font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Empty({ icon, title, children }: { icon: string; title: string; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-12 text-center">
      <Icon name={icon} className="text-[34px] text-faint" />
      <p className="display text-[18px] font-semibold">{title}</p>
      {children && <p className="max-w-[46ch] text-muted">{children}</p>}
    </div>
  );
}
