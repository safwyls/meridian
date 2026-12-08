import clsx from "clsx";
import { Command } from "cmdk";
import * as RDialog from "@radix-ui/react-dialog";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { call } from "../lib/ha";
import { areaOfEntity, domainOf, iconOf, isPrimary, nameOf, relTime, stateText } from "../lib/entity";
import { useAreaEntities } from "../lib/hooks";
import { useStore } from "../lib/store";
import { useBoardList } from "../views/Boards";
import { useBoards } from "../views/Lists";
import { runTap } from "./Tile";
import { Icon, Sheet } from "./ui";

function NavLink({ href, icon, label, active, count }: { href: string; icon: string; label: string; active: boolean; count?: number }) {
  return (
    <a href={href} aria-current={active ? "page" : undefined} className={clsx("flex h-9 items-center gap-3 rounded-[10px] px-3 text-[14.5px] transition-colors", active ? "bg-raised font-semibold text-ink" : "text-muted hover:bg-raised/60 hover:text-ink")}>
      <Icon name={icon} className="w-5 text-center text-[19px]" style={active ? { color: "var(--accent)" } : undefined} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count ? <span className="num h-5 min-w-5 rounded-full bg-[color-mix(in_srgb,#ffc46b_24%,transparent)] px-1.5 text-center text-[12px] font-semibold leading-5" title={`${count} lights on`}>{count}</span> : null}
    </a>
  );
}

function MiniLink({ href, icon, label, active }: { href: string; icon: string; label: string; active: boolean }) {
  return <a href={href} aria-label={label} title={label} aria-current={active ? "page" : undefined} className={clsx("grid h-10 w-10 place-items-center rounded-xl text-[21px]", active ? "bg-raised text-ink" : "text-muted hover:bg-raised/60 hover:text-ink")}><Icon name={icon} style={active ? { color: "var(--accent)" } : undefined} /></a>;
}
function MiniMenu({ icon, label, active, items }: { icon: string; label: string; active: boolean; items: { href: string; icon: string; label: string; count?: number }[] }) {
  if (!items.length) return null;
  return (
    <Menu.Root>
      <Menu.Trigger aria-label={label} title={label} className={clsx("grid h-10 w-10 place-items-center rounded-xl text-[21px] outline-none", active ? "bg-raised text-ink" : "text-muted hover:bg-raised/60 hover:text-ink")}><Icon name={icon} style={active ? { color: "var(--accent)" } : undefined} /></Menu.Trigger>
      <Menu.Portal>
        <Menu.Content side="right" align="start" sideOffset={10} className="menu !max-h-[80vh] min-w-[220px]">
          <Menu.Label className="px-2.5 pb-1 pt-1.5 text-[12.5px] font-semibold text-faint">{label}</Menu.Label>
          {items.map((it) => <Menu.Item key={it.href} asChild><a href={it.href} className="menu-item h-10"><Icon name={it.icon} className="w-5 text-center text-[19px] text-muted" /><span className="min-w-0 flex-1 truncate">{it.label}</span>{it.count ? <span className="num h-5 min-w-5 rounded-full bg-[color-mix(in_srgb,#ffc46b_24%,transparent)] px-1.5 text-center text-[12px] font-semibold leading-5">{it.count}</span> : null}</a></Menu.Item>)}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

function Palette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const states = useStore((s) => s.states), areas = useStore((s) => s.areas);
  const ids = useMemo(() => (open ? Object.keys(states).filter((id) => isPrimary(id, true)) : []), [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const areaName = useMemo(() => Object.fromEntries(areas.map((a) => [a.area_id, a.name])), [areas]);
  const [q, setQ] = useState("");
  useEffect(() => { if (open) setQ(""); }, [open]);
  const go = (fn: () => void) => { onClose(); fn(); };
  return (
    <RDialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <RDialog.Portal>
        <RDialog.Overlay className="overlay" />
        <RDialog.Content className="sheet !top-[12vh] !max-h-[70vh] !translate-y-0 !overflow-hidden max-sm:!bottom-auto max-sm:!rounded-[22px] max-sm:!w-[calc(100vw-16px)]" aria-describedby={undefined}>
          <RDialog.Title className="sr-only">Search</RDialog.Title>
          <Command loop>
            <div className="flex items-center gap-2 border-b border-line px-4"><Icon name="magnify" className="text-[20px] text-faint" />
              <Command.Input autoFocus value={q} onValueChange={setQ} placeholder="Find a light, a room, a scene" className="h-13 flex-1 bg-transparent py-4 text-[16px] outline-none placeholder:text-faint" /></div>
            <Command.List className="max-h-[52vh] overflow-auto p-2">
              <Command.Empty className="px-3 py-6 text-center text-muted">Nothing matches “{q}”.</Command.Empty>
              <Command.Group heading="Rooms" className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-[12.5px] [&_[cmdk-group-heading]]:text-faint">
                {areas.map((a) => <Command.Item key={a.area_id} value={`room ${a.name}`} onSelect={() => go(() => (location.hash = `#/room/${a.area_id}`))} className="menu-item"><Icon name={a.icon || "floor-plan"} className="text-muted" />{a.name}</Command.Item>)}
              </Command.Group>
              {q.length > 0 && <Command.Group heading="Entities" className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-[12.5px] [&_[cmdk-group-heading]]:text-faint">
                {ids.map((id) => { const e = states[id]; const d = domainOf(id); const quick = ["scene", "script", "light", "switch"].includes(d); return (
                  <Command.Item key={id} value={`${nameOf(e)} ${id} ${areaName[areaOfEntity(id) || ""] || ""}`} onSelect={() => go(() => useStore.getState().openMoreInfo(id))} className="menu-item">
                    <Icon name={iconOf(e)} className="text-muted" /><span className="min-w-0 flex-1 truncate">{nameOf(e)}</span>
                    <span className="num flex-none text-[13px] text-faint">{stateText(e)}</span>
                    {quick && <button type="button" className="btn h-7 px-2 text-[12.5px]" onClick={(ev) => { ev.stopPropagation(); runTap(e); }}>{d === "scene" ? "Activate" : d === "script" ? "Run" : "Toggle"}</button>}
                  </Command.Item>); })}
              </Command.Group>}
            </Command.List>
          </Command>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

function Notifications({ open, onClose }: { open: boolean; onClose: () => void }) {
  const list = useStore((s) => s.notifications), demo = useStore((s) => s.demo);
  const dismiss = (id: string) => (demo ? useStore.setState({ notifications: list.filter((n) => n.notification_id !== id) }) : call("persistent_notification", "dismiss", { notification_id: id }).catch(() => {}));
  return (
    <Sheet open={open} onClose={onClose} title="Notifications">
      <div className="p-5">
        <div className="mb-3 flex items-center justify-between"><p className="display text-[20px] font-semibold">Notifications</p><button type="button" className="btn btn-ghost btn-icon" aria-label="Close" onClick={onClose}><Icon name="close" /></button></div>
        {!list.length && <p className="py-6 text-center text-muted">No notifications from Home Assistant.</p>}
        <ul className="space-y-2">{list.map((n) => (
          <li key={n.notification_id} className="rounded-xl bg-raised p-3">
            <div className="flex items-start gap-3"><div className="min-w-0 flex-1">{n.title && <p className="font-semibold">{n.title}</p>}<p className="whitespace-pre-wrap break-words text-[14px] text-muted">{n.message}</p><p className="mt-1 text-[12.5px] text-faint">{relTime(n.created_at)}</p></div>
              <button type="button" className="btn h-8 text-[13.5px]" onClick={() => dismiss(n.notification_id)}>Dismiss</button></div>
          </li>))}</ul>
      </div>
    </Sheet>
  );
}

export function Shell({ route, children }: { route: string[]; children: ReactNode }) {
  const areas = useStore((s) => s.areas), floors = useStore((s) => s.floors), states = useStore((s) => s.states), status = useStore((s) => s.status);
  const notifications = useStore((s) => s.notifications), config = useStore((s) => s.config), demo = useStore((s) => s.demo), glow = useStore((s) => s.prefs.glow);
  const byArea = useAreaEntities();
  const boards = useBoards();
  const native = useBoardList();
  const [palette, setPalette] = useState(false), [bell, setBell] = useState(false);
  useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette(true); } else if (e.key === "/" && !/input|textarea|select/i.test((e.target as HTMLElement)?.tagName)) { e.preventDefault(); setPalette(true); } }; addEventListener("keydown", f); return () => removeEventListener("keydown", f); }, []);
  const page = route[0] || "home", arg = route[1];
  const rooms = areas.filter((a) => byArea[a.area_id]?.length);
  const lightsOn = (a: string) => (byArea[a] || []).filter((i) => domainOf(i) === "light" && states[i]?.state === "on").length;
  const floorGroups = floors.length > 1 ? [...floors.map((f) => ({ name: f.name, rooms: rooms.filter((r) => r.floor_id === f.floor_id) })), { name: "Elsewhere", rooms: rooms.filter((r) => !floors.some((f) => f.floor_id === r.floor_id)) }].filter((g) => g.rooms.length) : [{ name: "Rooms", rooms }];
  const tabs: [string, string, string, boolean][] = [["#/", "home-variant", "Home", page === "home"], ["#/rooms", "floor-plan", "Rooms", page === "rooms" || page === "room"], ["#/all", "format-list-bulleted", "Everything", page === "all"], ["#/more", "dots-horizontal", "More", ["more", "dashboards", "dash", "board", "automations", "activity", "settings"].includes(page)]];

  return (
    <div className="relative min-h-full">
      {glow && <div className="backdrop" />}
      <aside className="fixed inset-y-0 left-0 z-10 hidden w-[248px] flex-col border-r border-line bg-[color-mix(in_srgb,var(--bg)_82%,transparent)] backdrop-blur-xl min-[1400px]:flex">
        <a href="#/" className="flex items-center gap-2.5 px-5 pb-4 pt-5">
          <svg viewBox="0 0 64 64" className="h-8 w-8" aria-hidden><path d="M12 42a20 20 0 0 1 40 0" fill="none" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" /><circle cx="43" cy="26" r="5" fill="var(--accent)" /><path d="M12 50h40" stroke="var(--faint)" strokeWidth="4" strokeLinecap="round" /></svg>
          <span><span className="display block text-[19px] font-semibold leading-none">Meridian</span><span className="block text-[12.5px] text-muted">{config?.location_name || "Home"}</span></span>
        </a>
        <div className="mx-3 mb-3 flex gap-2">
          <button type="button" onClick={() => setPalette(true)} className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-[10px] border border-line bg-surface px-3 text-[14px] text-faint hover:border-faint"><Icon name="magnify" className="text-[18px]" /><span className="flex-1 text-left">Search</span><kbd className="rounded border border-line px-1.5 text-[11.5px]">Ctrl K</kbd></button>
          <button type="button" className="btn btn-icon relative bg-surface" aria-label={`Notifications, ${notifications.length}`} onClick={() => setBell(true)}><Icon name={notifications.length ? "bell" : "bell-outline"} />{notifications.length > 0 && <span className="num absolute -right-1 -top-1 h-[18px] min-w-[18px] rounded-full bg-accent px-1 text-center text-[11.5px] font-bold leading-[18px] text-on-accent">{notifications.length}</span>}</button>
        </div>
        {(status === "reconnecting" || demo) && <div className="mx-3 mb-2 flex gap-1.5">{status === "reconnecting" && <span className="chip border-warn text-warn"><Icon name="wifi-off" />Reconnecting</span>}{demo && <a className="chip" href={location.pathname} title="Leave the demo and sign in">Demo data</a>}</div>}
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-4" aria-label="Main">
          <NavLink href="#/" icon="home-variant" label="Home" active={page === "home"} />
          {floorGroups.map((g) => (
            <div key={g.name}><p className="px-3 pb-1 pt-4 text-[12.5px] font-semibold text-faint">{g.name}</p>
              {g.rooms.map((a) => <NavLink key={a.area_id} href={`#/room/${a.area_id}`} icon={a.icon || "floor-plan"} label={a.name} active={page === "room" && arg === a.area_id} count={lightsOn(a.area_id)} />)}</div>
          ))}
          {native.length > 0 && <><p className="px-3 pb-1 pt-4 text-[12.5px] font-semibold text-faint">Dashboards</p>{native.map((b) => <NavLink key={b.key} href={`#/board/${b.key}`} icon={b.icon} label={b.title} active={page === "board" && arg === b.key} />)}</>}
          {boards.length > 0 && <><p className="px-3 pb-1 pt-4 text-[12.5px] font-semibold text-faint">From Home Assistant</p>{boards.map((d) => <NavLink key={d.url_path} href={`#/dash/${d.url_path}`} icon={d.icon || "view-dashboard"} label={d.title} active={page === "dash" && arg === d.url_path} />)}</>}
          <p className="px-3 pb-1 pt-4 text-[12.5px] font-semibold text-faint">House</p>
          <NavLink href="#/all" icon="format-list-bulleted" label="Everything" active={page === "all"} />
          <NavLink href="#/automations" icon="robot" label="Routines" active={page === "automations"} />
          <NavLink href="#/activity" icon="history" label="Activity" active={page === "activity"} />
          <NavLink href="#/settings" icon="cog" label="Settings" active={page === "settings"} />
        </nav>
      </aside>

      {/* Narrower screens (a wall tablet in landscape) get an icon rail, so the pages keep their width. */}
      <aside className="fixed inset-y-0 left-0 z-10 hidden w-[60px] flex-col items-center gap-1 border-r border-line bg-[color-mix(in_srgb,var(--bg)_82%,transparent)] py-3 backdrop-blur-xl lg:max-[1399px]:flex">
        <a href="#/" aria-label="Home" className="mb-1 grid h-10 w-10 place-items-center"><svg viewBox="0 0 64 64" className="h-8 w-8" aria-hidden><path d="M12 42a20 20 0 0 1 40 0" fill="none" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" /><circle cx="43" cy="26" r="5" fill="var(--accent)" /><path d="M12 50h40" stroke="var(--faint)" strokeWidth="4" strokeLinecap="round" /></svg></a>
        <MiniLink href="#/" icon="home-variant" label="Home" active={page === "home"} />
        <MiniMenu icon="floor-plan" label="Rooms" active={page === "room"} items={rooms.map((a) => ({ href: `#/room/${a.area_id}`, icon: a.icon || "floor-plan", label: a.name, count: lightsOn(a.area_id) }))} />
        <MiniMenu icon="view-dashboard" label="Dashboards" active={page === "board" || page === "dash"} items={[...native.map((b) => ({ href: `#/board/${b.key}`, icon: b.icon, label: b.title })), ...boards.map((d) => ({ href: `#/dash/${d.url_path}`, icon: d.icon || "view-dashboard-outline", label: `${d.title} (Home Assistant)` }))]} />
        <MiniLink href="#/all" icon="format-list-bulleted" label="Everything" active={page === "all"} />
        <MiniLink href="#/automations" icon="robot" label="Routines" active={page === "automations"} />
        <MiniLink href="#/activity" icon="history" label="Activity" active={page === "activity"} />
        <span className="flex-1" />
        {status === "reconnecting" && <span className="grid h-10 w-10 place-items-center text-[20px] text-warn" title="Reconnecting"><Icon name="wifi-off" /></span>}
        <button type="button" className="grid h-10 w-10 place-items-center rounded-xl text-[21px] text-muted hover:bg-raised hover:text-ink" aria-label="Search" title="Search" onClick={() => setPalette(true)}><Icon name="magnify" /></button>
        <button type="button" className="relative grid h-10 w-10 place-items-center rounded-xl text-[21px] text-muted hover:bg-raised hover:text-ink" aria-label={`Notifications, ${notifications.length}`} title="Notifications" onClick={() => setBell(true)}><Icon name={notifications.length ? "bell" : "bell-outline"} />{notifications.length > 0 && <span className="num absolute right-0 top-0 h-[17px] min-w-[17px] rounded-full bg-accent px-1 text-center text-[11px] font-bold leading-[17px] text-on-accent">{notifications.length}</span>}</button>
        <MiniLink href="#/settings" icon="cog" label="Settings" active={page === "settings"} />
      </aside>

      <div className="relative z-[1] lg:max-[1399px]:pl-[60px] min-[1400px]:pl-[248px]">
        <div className="sticky top-0 z-20 flex items-center gap-2 border-b border-line bg-[color-mix(in_srgb,var(--bg)_85%,transparent)] px-4 py-2.5 backdrop-blur-xl lg:hidden">
          <span className="display flex-1 text-[18px] font-semibold lg:hidden">Meridian</span>
          {status === "reconnecting" && <span className="chip border-warn text-warn"><Icon name="wifi-off" />Reconnecting</span>}
          {demo && <a className="chip" href={location.pathname} title="Leave the demo and sign in">Demo data</a>}
          <button type="button" className="btn btn-icon lg:hidden" aria-label="Search" onClick={() => setPalette(true)}><Icon name="magnify" /></button>
          <button type="button" className="btn btn-icon relative" aria-label={`Notifications, ${notifications.length}`} onClick={() => setBell(true)}><Icon name={notifications.length ? "bell" : "bell-outline"} />{notifications.length > 0 && <span className="num absolute -right-1 -top-1 h-[18px] min-w-[18px] rounded-full bg-accent px-1 text-center text-[11.5px] font-bold leading-[18px] text-on-accent">{notifications.length}</span>}</button>
        </div>
        <main className="mx-auto w-full max-w-[1500px] px-4 pb-28 pt-5 lg:max-[1399px]:px-5 lg:max-[1399px]:pb-6 lg:max-[1399px]:pt-4 min-[1400px]:px-8 min-[1400px]:pb-10 min-[1400px]:pt-7">{children}</main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-line bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden" aria-label="Main">
        {tabs.map(([href, icon, label, active]) => <a key={href} href={href} aria-current={active ? "page" : undefined} className={clsx("flex h-[58px] flex-col items-center justify-center gap-0.5 text-[12px]", active ? "font-semibold text-ink" : "text-muted")}><Icon name={icon} className="text-[22px]" style={active ? { color: "var(--accent)" } : undefined} />{label}</a>)}
      </nav>
      <Palette open={palette} onClose={() => setPalette(false)} />
      <Notifications open={bell} onClose={() => setBell(false)} />
    </div>
  );
}
