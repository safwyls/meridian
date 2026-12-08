import clsx from "clsx";
import type { ReactNode } from "react";
import { act } from "../lib/ha";
import { activeColor, domainOf, iconOf, isActive, nameOf, shortName, stateText, TOGGLE_DOMAINS, UNAVAILABLE } from "../lib/entity";
import { useEntity, useStore } from "../lib/store";
import { runTap } from "./Tile";
import { Icon, Select, Switch } from "./ui";

/** One line per entity with the control inline: a switch, a picker, a button, or just the value. */
export function EntityRow({ id, name, icon, prefix, secondary }: { id: string; name?: string; icon?: string; prefix?: string; secondary?: string }) {
  const e = useEntity(id);
  const open = () => useStore.getState().openMoreInfo(id);
  if (!e) return <div className="flex min-h-[48px] items-center gap-3 px-1 text-muted"><Icon name="help-circle-outline" className="text-[20px]" /><span className="truncate">{name || id}</span><span className="ml-auto text-[13px]">Not found</span></div>;
  const d = domainOf(id), off = UNAVAILABLE.has(e.state), on = isActive(e);
  let control: ReactNode;
  if (off && !["button", "input_button", "scene"].includes(d)) control = <span className="text-[13.5px] text-faint">{stateText(e)}</span>;
  else if (TOGGLE_DOMAINS.has(d) && d !== "media_player") control = <Switch checked={e.state === "on"} label={nameOf(e)} onChange={(v) => act(id, v ? "turn_on" : "turn_off", {}, d === "group" ? "homeassistant" : undefined)} />;
  else if (d === "select" || d === "input_select") control = <Select label={nameOf(e)} value={e.state} options={e.attributes.options || []} onChange={(v) => act(id, "select_option", { option: v })} className="h-8 max-w-[170px] text-[13.5px]" />;
  else if (["button", "input_button", "scene", "script"].includes(d)) control = <button type="button" className="btn h-8 text-[13.5px]" onClick={(ev) => { ev.stopPropagation(); runTap(e); }}>{d === "scene" ? "Activate" : d === "script" ? "Run" : "Press"}</button>;
  else if (d === "lock" || d === "cover") control = <button type="button" className="btn h-8 text-[13.5px]" onClick={(ev) => { ev.stopPropagation(); runTap(e); }}>{d === "lock" ? (e.state === "locked" ? "Unlock" : "Lock") : e.state === "closed" ? "Open" : "Close"}</button>;
  else control = <span className="num text-[14px] font-semibold">{stateText(e)}</span>;
  return (
    <div role="button" tabIndex={0} onClick={open} onKeyDown={(ev) => ev.key === "Enter" && open()} className={clsx("flex min-h-[48px] cursor-pointer items-center gap-3 rounded-lg px-1 hover:bg-raised/60", off && "opacity-60")}>
      <Icon name={iconOf(e, icon)} className="w-6 flex-none text-center text-[20px]" style={{ color: on ? activeColor(e) : "var(--faint)" }} />
      <div className="min-w-0 flex-1"><p className="truncate text-[14.5px]">{name || shortName(e, prefix)}</p>{secondary && <p className="truncate text-[12.5px] text-faint">{secondary}</p>}</div>
      <div className="flex flex-none items-center gap-2">{control}</div>
    </div>
  );
}
