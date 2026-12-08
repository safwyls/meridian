import { Toaster } from "sonner";
import { useRoute } from "./lib/hooks";
import { useStore } from "./lib/store";
import { useTheme } from "./lib/theme";
import { Idle } from "./components/Idle";
import { Dashboard } from "./components/lovelace";
import { MoreInfo } from "./components/MoreInfo";
import { DeviceSheet } from "./components/panels";
import { Shell } from "./components/Shell";
import { Icon } from "./components/ui";
import { Activity } from "./views/Activity";
import { Board } from "./views/Boards";
import { Automations } from "./views/Automations";
import { Everything } from "./views/Everything";
import { Home } from "./views/Home";
import { DashboardsList, MoreList, RoomsList } from "./views/Lists";
import { Room } from "./views/Room";
import { Settings } from "./views/Settings";

export default function App() {
  const status = useStore((s) => s.status), error = useStore((s) => s.error), hasStates = useStore((s) => Object.keys(s.states).length > 0);
  const route = useRoute();
  const light = useTheme();
  if (status === "error") return (
    <div className="grid min-h-full place-items-center p-6"><div className="card max-w-[440px] p-6 text-center">
      <Icon name="lan-disconnect" className="text-[38px] text-bad" /><h1 className="display mt-2 text-[22px] font-semibold">Can't reach Home Assistant</h1>
      <p className="mt-1 text-muted">{error}</p><p className="mt-1 text-[13.5px] text-muted">This page has to be opened from your Home Assistant address, under /local/.</p>
      <div className="mt-4 flex justify-center gap-2"><button type="button" className="btn btn-primary" onClick={() => location.reload()}>Try again</button><a className="btn" href="?demo">Open the demo</a></div>
    </div></div>);
  if (status === "loading" || !hasStates) return <div className="grid min-h-full place-items-center"><p className="display animate-pulse text-[20px] text-muted">Connecting to your home</p></div>;
  const [page, arg] = [route[0] || "home", route[1]];
  return (
    <>
      <Shell route={route}>
        {page === "home" ? <Home /> : page === "room" && arg ? <Room key={arg} areaId={arg} /> : page === "board" && arg ? <Board key={arg} name={arg} /> : page === "rooms" ? <RoomsList /> : page === "dash" && arg ? <Dashboard key={arg} urlPath={arg === "lovelace" ? null : arg} />
          : page === "dashboards" ? <DashboardsList /> : page === "all" ? <Everything args={route.slice(1)} /> : page === "automations" ? <Automations /> : page === "activity" ? <Activity /> : page === "settings" ? <Settings /> : page === "more" ? <MoreList /> : <Home />}
      </Shell>
      <DeviceSheet />
      <MoreInfo />
      <Idle />
      <Toaster theme={light ? "light" : "dark"} position="bottom-center" toastOptions={{ style: { background: "var(--raised)", border: "1px solid var(--line)", color: "var(--ink)", fontFamily: "var(--font-sans)" } }} offset={76} />
    </>
  );
}
