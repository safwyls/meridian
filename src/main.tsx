import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { start } from "./lib/ha";
import { toast } from "sonner";
import { checkForUpdate, registerPwa } from "./lib/pwa";
import { startWakeLock } from "./lib/wake";
import "./index.css";

registerPwa();
startWakeLock();
if (!new URLSearchParams(location.search).has("demo")) {
  checkForUpdate(true);
  const later = () => checkForUpdate(false, () => toast("A new version of Meridian is ready", { id: "update", duration: Infinity, action: { label: "Reload", onClick: () => location.reload() } }));
  setInterval(later, 30 * 60 * 1000);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && later());
}
start();
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
