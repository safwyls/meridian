import { act } from "../lib/ha";
import { domainOf, iconOf, nameOf, relTime } from "../lib/entity";
import { useEntity, useStore } from "../lib/store";
import { Panel } from "../components/panels";
import { runTap } from "../components/Tile";
import { Icon, Switch } from "../components/ui";

function Row({ id }: { id: string }) {
  const e = useEntity(id);
  if (!e) return null;
  const d = domainOf(id);
  const last = d === "scene" ? (isNaN(Date.parse(e.state)) ? null : e.state) : e.attributes.last_triggered;
  return (
    <div className="flex min-h-[54px] items-center gap-3 border-b border-line py-1.5 last:border-0">
      <span className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-raised text-[19px]" style={{ color: d === "automation" && e.state !== "on" ? "var(--faint)" : "var(--accent)" }}><Icon name={iconOf(e)} /></span>
      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => useStore.getState().openMoreInfo(id)}>
        <span className="block truncate text-[14.5px] font-semibold">{nameOf(e)}</span>
        <span className="block truncate text-[12.5px] text-muted">{e.state === "unavailable" ? "Unavailable" : d === "script" && e.state === "on" ? "Running now" : last ? `Last ${d === "scene" ? "used" : "ran"} ${relTime(last)}` : d === "scene" ? "Not used yet" : "Has not run yet"}</span>
      </button>
      {d === "automation" ? <><button type="button" className="btn h-8 text-[13.5px]" onClick={() => act(id, "trigger", { skip_condition: true })}>Run</button><Switch checked={e.state === "on"} label={`Enable ${nameOf(e)}`} onChange={(v) => act(id, v ? "turn_on" : "turn_off")} /></>
        : <button type="button" className="btn btn-primary h-8 text-[13.5px]" onClick={() => runTap(e)}>{d === "scene" ? "Activate" : e.state === "on" ? "Stop" : "Run"}</button>}
    </div>
  );
}

export function Automations() {
  const states = useStore((s) => s.states), hassUrl = useStore((s) => s.hassUrl), demo = useStore((s) => s.demo);
  const of = (d: string) => Object.keys(states).filter((i) => domainOf(i) === d).sort((a, b) => nameOf(states[a]).localeCompare(nameOf(states[b])));
  const scenes = of("scene"), scripts = of("script"), autos = of("automation");
  const link = (path: string, label: string) => (demo ? null : <a className="text-[13px] font-semibold text-muted hover:text-ink" href={`${hassUrl}${path}`} target="_blank" rel="noreferrer">{label}</a>);
  const empty = (what: string) => <p className="py-3 text-[14px] text-muted">No {what} yet. Create one in Home Assistant and it appears here.</p>;
  return (
    <>
      <header className="mb-5"><h1 className="display text-[30px] font-semibold leading-tight">Routines</h1><p className="text-[13.5px] text-muted">Scenes set the house to a saved state. Scripts run a sequence. Automations run on their own.</p></header>
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Panel title="Scenes" icon="palette-outline" meta={`${scenes.length}`} action={link("/config/scene/dashboard", "Edit")} className="!mb-0">{scenes.length ? scenes.map((id) => <Row key={id} id={id} />) : empty("scenes")}</Panel>
        <Panel title="Scripts" icon="script-text-outline" meta={`${scripts.length}`} action={link("/config/script/dashboard", "Edit")} className="!mb-0">{scripts.length ? scripts.map((id) => <Row key={id} id={id} />) : empty("scripts")}</Panel>
        <Panel title="Automations" icon="robot-outline" meta={autos.length ? `${autos.filter((a) => states[a].state === "on").length} of ${autos.length} on` : "0"} action={link("/config/automation/dashboard", autos.length ? "Edit" : "Create")} className="!mb-0">{autos.length ? autos.map((id) => <Row key={id} id={id} />) : empty("automations")}</Panel>
      </div>
    </>
  );
}
