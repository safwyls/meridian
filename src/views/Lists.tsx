import { useAreaEntities } from "../lib/hooks";
import { useBoardList } from "./Boards";
import { useStore } from "../lib/store";
import { Icon } from "../components/ui";

const Item = ({ href, icon, label, hint }: { href: string; icon: string; label: string; hint?: string }) => (
  <a href={href} className="card flex items-center gap-3 p-4"><Icon name={icon} className="text-[22px] text-muted" /><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{label}</span>{hint && <span className="block truncate text-[13px] text-muted">{hint}</span>}</span><Icon name="chevron-right" className="text-faint" /></a>
);

export function RoomsList() {
  const areas = useStore((s) => s.areas), byArea = useAreaEntities();
  return <><h1 className="display mb-5 text-[34px] font-semibold">Rooms</h1><div className="grid gap-2">{areas.filter((a) => byArea[a.area_id]?.length).map((a) => <Item key={a.area_id} href={`#/room/${a.area_id}`} icon={a.icon || "floor-plan"} label={a.name} hint={`${byArea[a.area_id].length} entities`} />)}{byArea._none?.length ? <Item href="#/room/_none" icon="help-circle-outline" label="Not in a room" hint={`${byArea._none.length} entities`} /> : null}</div></>;
}
export function DashboardsList() {
  const dashboards = useBoards(), native = useBoardList();
  return <><h1 className="display mb-5 text-[34px] font-semibold">Dashboards</h1><div className="mb-6 grid gap-2">{native.map((b) => <Item key={b.key} href={`#/board/${b.key}`} icon={b.icon} label={b.title} />)}</div>{dashboards.length > 0 && <p className="mb-2 text-[13.5px] font-semibold text-muted">From Home Assistant</p>}<div className="grid gap-2">{dashboards.map((d) => <Item key={d.url_path} href={`#/dash/${d.url_path}`} icon={d.icon || "view-dashboard"} label={d.title} />)}</div></>;
}
export function MoreList() {
  return <><h1 className="display mb-5 text-[34px] font-semibold">More</h1><div className="grid gap-2"><Item href="#/dashboards" icon="view-dashboard" label="Dashboards" hint="Lights, climate, cameras and more" /><Item href="#/automations" icon="robot" label="Routines" hint="Scenes, scripts and automations" /><Item href="#/activity" icon="history" label="Activity" hint="What changed and when" /><Item href="#/settings" icon="cog" label="Settings" hint="Theme, favourites, sign out" /></div></>;
}
/** Dashboards with a saved layout this app can read. The built-in map has none. */
export function useBoards(): { url_path: string; title: string; icon?: string }[] {
  const d = useStore((s) => s.dashboards);
  return d.filter((x) => x.url_path && x.url_path !== "map" && x.id !== "map");
}
