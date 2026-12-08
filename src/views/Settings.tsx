import { setPrefs, signOut } from "../lib/ha";
import { nameOf } from "../lib/entity";
import { ACCENTS } from "../lib/theme";
import { usePwa } from "../lib/pwa";
import { useStore } from "../lib/store";
import { setWakeWanted, useWake } from "../lib/wake";
import type { Prefs } from "../lib/types";
import { Panel } from "../components/panels";
import { Icon, Select, Switch } from "../components/ui";
import { approachSupported, setApproachSense, useApproachSense, type Sense } from "../lib/approach";
import { toast } from "sonner";
import { BIN_COLORS, BIN_EVERY, nextPickup, toISO, whenLabel } from "../lib/bins";
import type { Bin } from "../lib/types";
import { IDLE_CHOICES, setIdleMinutes, useIdleMinutes } from "../lib/idle";

const THEMES: [Prefs["theme"], string, string][] = [["sun", "Follow daylight", "Light while the sun is up at home, dark after sunset"], ["auto", "Match this device", "Uses the device's own light or dark setting"], ["dark", "Dark", ""], ["light", "Light", ""]];

function PinList({ ids, empty, onRemove, removeLabel }: { ids: string[]; empty: string; onRemove: (id: string) => void; removeLabel: string }) {
  const states = useStore((s) => s.states);
  if (!ids.length) return <p className="text-muted">{empty}</p>;
  return <ul>{ids.map((id) => (
    <li key={id} className="flex min-h-[46px] items-center gap-3 border-b border-line last:border-0">
      <button type="button" className="min-w-0 flex-1 truncate text-left" onClick={() => useStore.getState().openMoreInfo(id)}>{nameOf(states[id], id)}</button>
      <button type="button" className="btn h-8 text-[13.5px]" onClick={() => onRemove(id)}>{removeLabel}</button>
    </li>))}</ul>;
}

export function Settings() {
  const prefs = useStore((s) => s.prefs), config = useStore((s) => s.config), user = useStore((s) => s.user), demo = useStore((s) => s.demo), hassUrl = useStore((s) => s.hassUrl);
  const pwa = usePwa();
  const wake = useWake();
  const idle = useIdleMinutes();
  const sense = useApproachSense(), camOk = approachSupported();
  return (
    <div>
      <header className="mb-5"><h1 className="display text-[30px] font-semibold leading-tight">Settings</h1><p className="text-[13.5px] text-muted">Saved to your Home Assistant user, so every device you sign in on looks the same.</p></header>
      <div className="gap-4 lg:columns-2">
      <Panel title="Appearance" icon="palette-outline">
        <div className="grid gap-2 sm:grid-cols-2">{THEMES.map(([value, label, hint]) => (
          <button key={value} type="button" onClick={() => setPrefs({ theme: value })} className="card flex items-start gap-3 p-3 text-left" style={prefs.theme === value ? { borderColor: "var(--accent)" } : undefined} aria-pressed={prefs.theme === value}>
            <Icon name={prefs.theme === value ? "radiobox-marked" : "radiobox-blank"} className="mt-0.5 text-[19px]" style={{ color: prefs.theme === value ? "var(--accent)" : "var(--faint)" }} />
            <span><span className="block font-semibold">{label}</span>{hint && <span className="block text-[13px] text-muted">{hint}</span>}</span>
          </button>))}</div>
        <p className="mb-2 mt-5 text-[14px] text-muted">Accent colour</p>
        <div className="flex flex-wrap gap-2.5">{Object.entries(ACCENTS).map(([k, v]) => (
          <button key={k} type="button" aria-label={k} title={k.charAt(0).toUpperCase() + k.slice(1)} aria-pressed={prefs.accent === k} onClick={() => setPrefs({ accent: k })}
            className="grid h-10 w-10 place-items-center rounded-full text-[20px]" style={{ background: v[0], color: "#15120a", outline: prefs.accent === k ? "2px solid var(--ink)" : "none", outlineOffset: 3 }}>{prefs.accent === k && <Icon name="check" />}</button>))}</div>
        <label className="mt-5 flex items-center justify-between gap-4"><span><span className="block font-semibold">Corner glow</span><span className="block text-[13px] text-muted">A soft wash of the accent colour behind the page, like the wall panel</span></span><Switch checked={prefs.glow} onChange={(v) => setPrefs({ glow: v })} label="Corner glow" /></label>
      </Panel>

      <Panel title="Favourites" icon="star-outline"><PinList ids={prefs.favorites} empty="Open any entity and tap the star to pin it to the top of Home." removeLabel="Remove" onRemove={(id) => setPrefs({ favorites: prefs.favorites.filter((f) => f !== id) })} /></Panel>
      <Panel title="Hidden from dashboards" icon="eye-off-outline"><PinList ids={prefs.hidden} empty="Nothing is hidden. Use “Hide from dashboards” in an entity's details to declutter Home and the room pages." removeLabel="Show again" onRemove={(id) => setPrefs({ hidden: prefs.hidden.filter((f) => f !== id) })} /></Panel>

      <BinSettings />
      <Panel title="This device" icon="tablet">
        <label className="flex items-center justify-between gap-4">
          <span><span className="block font-semibold">Keep screen on</span>
            <span className="block text-[13px] text-muted">{!wake.supported ? "Needs your https address. This browser will not allow it on this page." : wake.wanted ? (wake.active ? "On. The screen stays awake while Meridian is showing." : "On. It takes effect the next time you touch the screen.") : "Stops this device's screen from sleeping while Meridian is open. Only applies to this device."}</span></span>
          <Switch checked={wake.wanted} disabled={!wake.supported} onChange={setWakeWanted} label="Keep screen on" />
        </label>
        <div className="mt-4 flex items-center justify-between gap-4 border-t border-line pt-4">
          <span><span className="block font-semibold">Idle screen</span>
            <span className="block text-[13px] text-muted">{idle ? "Shows a large clock and a few readings when nothing has been touched. Tap to come back." : "Off. Meridian stays on whatever page you left it on."}</span></span>
          <Select label="Idle screen" className="flex-none" value={String(idle)} onChange={(v) => setIdleMinutes(Number(v))} options={IDLE_CHOICES.map((m) => ({ value: String(m), label: m ? `After ${m} minute${m === 1 ? "" : "s"}` : "Never" }))} />
        </div>
        {idle > 0 && <div className="mt-4 flex items-center justify-between gap-4 border-t border-line pt-4">
          <span><span className="block font-semibold">Wake on approach</span>
            <span className="block text-[13px] text-muted">{!camOk ? "Needs your https address and a camera. This browser will not allow it on this page." : sense === "off" ? "Uses the front camera to leave the idle screen when someone walks up. The camera only runs while idle, and no picture leaves this device." : "On. Movement wakes the screen; if nobody touches it within 30 seconds it goes back to idle."}</span></span>
          <Select label="Wake on approach" className="flex-none" value={camOk ? sense : "off"} onChange={async (v) => { if (!(await setApproachSense(v as Sense))) toast("Meridian could not use the camera", { description: "Allow camera access for this site in the browser's site settings, then try again." }); }}
            options={[{ value: "off", label: "Off" }, { value: "low", label: "Low sensitivity" }, { value: "normal", label: "Normal" }, { value: "high", label: "High sensitivity" }]} />
        </div>}
      </Panel>
      <Panel title="Install as an app" icon="cellphone-arrow-down">
        {pwa.standalone ? <p className="text-muted">Installed. You are using the app now.</p>
          : !pwa.secure ? <p className="text-muted">Installing needs a secure address. This page was opened over plain http, where browsers only allow a home-screen shortcut. Open it from your https address (your Home Assistant Cloud remote link, for example) and an Install button appears here.</p>
          : pwa.canPrompt ? <div className="flex flex-wrap items-center justify-between gap-3"><p className="min-w-0 flex-1 text-muted">Adds Meridian to your home screen or desktop with its own window and icon.</p><button type="button" className="btn btn-primary" onClick={pwa.install}><Icon name="download" />Install</button></div>
          : pwa.ios ? <p className="text-muted">In Safari, tap Share, then “Add to Home Screen”.</p>
          : <p className="text-muted">Use your browser's menu and choose “Install app” or “Add to Home screen”. If the option is missing, the app may already be installed.</p>}
      </Panel>
      <Panel title="Connection" icon="lan-connect">
        <dl className="text-[14.5px]">
          {[["Home", config?.location_name], ["Home Assistant", demo ? "Demo data" : `${config?.version ?? ""} at ${hassUrl}`], ["Signed in as", user?.name]].map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-line py-2.5 last:border-0"><dt className="text-muted">{k}</dt><dd className="min-w-0 truncate text-right font-semibold">{v || "Unknown"}</dd></div>)}
        </dl>
        {!demo && <div className="mt-3 flex flex-wrap gap-2"><a className="btn" href={hassUrl} target="_blank" rel="noreferrer">Open Home Assistant<Icon name="open-in-new" /></a><button type="button" className="btn" onClick={signOut}>Sign out of this device</button></div>}
      </Panel>
      </div>
    </div>
  );
}

/** Collection days: a name, a colour, how often, and any one date the truck comes. Everything else is worked out from those. */
function BinSettings() {
  const bins = useStore((s) => s.prefs.bins) ?? [];
  const save = (next: Bin[]) => setPrefs({ bins: next });
  const patch = (id: string, p: Partial<Bin>) => save(bins.map((b) => (b.id === id ? { ...b, ...p } : b)));
  const add = () => {
    const used = new Set(bins.map((b) => b.color)), preset = ([["Trash", "grey"], ["Recycling", "blue"], ["Yard debris", "green"], ["Glass", "red"]] as const).find(([, c]) => !used.has(c)) || ["Bin", "grey"];
    const d = new Date(); d.setDate(d.getDate() + 1);
    save([...bins, { id: Math.random().toString(36).slice(2, 9), name: preset[0], color: preset[1], every: 1, anchor: toISO(d) }]);
  };
  return (
    <Panel title="Bin collection" icon="trash-can-outline">
      {bins.length === 0 && <p className="mb-3 text-[13.5px] text-muted">Add each bin with its next collection date. Home shows what goes out next, with a reminder the evening before and on the day.</p>}
      <ul className="space-y-3">
        {bins.map((b) => { const next = nextPickup(b), days = Math.round((next.getTime() - new Date(new Date().toDateString()).getTime()) / 86400000); return (
          <li key={b.id} className="rounded-[14px] border border-line p-3">
            <div className="flex items-center gap-2">
              <Icon name="trash-can" className="flex-none text-[24px]" style={{ color: (BIN_COLORS[b.color] || BIN_COLORS.grey).hex }} />
              <input className="input min-w-0 flex-1 font-semibold" aria-label="Bin name" value={b.name} maxLength={24} onChange={(e) => patch(b.id, { name: e.target.value })} />
              <button type="button" className="btn btn-ghost btn-icon flex-none" aria-label={`Remove ${b.name}`} onClick={() => save(bins.filter((x) => x.id !== b.id))}><Icon name="close" /></button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Select label="Bin colour" value={b.color} onChange={(v) => patch(b.id, { color: v })} options={Object.entries(BIN_COLORS).map(([value, c]) => ({ value, label: c.label }))} />
              <Select label="How often" value={String(b.every)} onChange={(v) => patch(b.id, { every: Number(v) })} options={BIN_EVERY.map((n) => ({ value: String(n), label: n === 1 ? "Every week" : `Every ${n} weeks` }))} />
              <label className="flex items-center gap-2 text-[13px] text-muted">Next on
                <input type="date" className="input" aria-label={`Next collection for ${b.name}`} value={toISO(next)} onChange={(e) => e.target.value && patch(b.id, { anchor: e.target.value })} />
              </label>
              <span className="num text-[13px] text-muted">{whenLabel(next, days)}</span>
            </div>
          </li>
        ); })}
      </ul>
      <button type="button" className="btn mt-3" onClick={add}><Icon name="plus" />Add a bin</button>
    </Panel>
  );
}
