export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, any>;
  last_changed: string;
  last_updated: string;
}
export interface Area { area_id: string; name: string; icon?: string | null; floor_id?: string | null; picture?: string | null }
export interface Floor { floor_id: string; name: string; level?: number | null; icon?: string | null }
export interface Device { id: string; name: string | null; name_by_user?: string | null; area_id?: string | null; manufacturer?: string | null; model?: string | null; entry_type?: string | null; disabled_by?: string | null }
export interface RegEntity { entity_id: string; device_id?: string | null; area_id?: string | null; hidden_by?: string | null; disabled_by?: string | null; entity_category?: string | null; name?: string | null; icon?: string | null; platform?: string; labels?: string[] }
/** A wheelie bin and its collection cycle: `anchor` is any one known collection date (YYYY-MM-DD), repeated every `every` weeks. */
export interface Bin { id: string; name: string; color: string; every: number; anchor: string }
export interface Prefs {
  bins?: Bin[];
  theme: "dark" | "light" | "auto" | "sun";
  accent: string;
  glow: boolean;
  favorites: string[];
  hidden: string[];
  showAdvanced: boolean;
}
