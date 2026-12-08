import { create } from "zustand";
import type { Connection } from "home-assistant-js-websocket";
import type { Area, Device, Floor, HassEntity, Prefs, RegEntity } from "./types";

export const DEFAULT_PREFS: Prefs = { theme: "sun", accent: "amber", glow: true, favorites: [], hidden: [], showAdvanced: false };

interface State {
  status: "loading" | "ready" | "error" | "reconnecting";
  error?: string;
  demo: boolean;
  hassUrl: string;
  conn: Connection | null;
  states: Record<string, HassEntity>;
  areas: Area[];
  floors: Floor[];
  devices: Record<string, Device>;
  registry: Record<string, RegEntity>;
  config: any;
  user: any;
  notifications: any[];
  dashboards: any[];
  prefs: Prefs;
  moreInfo: string | null;
  deviceSheet: string | null;
  openDevice: (key: string | null) => void;
  openMoreInfo: (id: string | null) => void;
}

export const useStore = create<State>((set) => ({
  status: "loading",
  demo: false,
  hassUrl: "",
  conn: null,
  states: {},
  areas: [],
  floors: [],
  devices: {},
  registry: {},
  config: null,
  user: null,
  notifications: [],
  dashboards: [],
  prefs: DEFAULT_PREFS,
  moreInfo: null,
  deviceSheet: null,
  openDevice: (key) => set({ deviceSheet: key }),
  openMoreInfo: (id) => set({ moreInfo: id }),
}));

export const useEntity = (id: string | undefined | null) => useStore((s) => (id ? s.states[id] : undefined));
