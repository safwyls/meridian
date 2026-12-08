import { useEffect, useMemo, useState } from "react";
import { useStore } from "./store";
import { areaOfEntity, domainOf, isPrimary } from "./entity";

export function useRoute(): string[] {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const f = () => { setHash(location.hash); window.scrollTo(0, 0); }; addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  return hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
}

export const isSegment = (id: string) => /_segment_\d+$/.test(id);

/** Entity ids per area, recomputed only when the registries or the set of entities change. */
export function useAreaEntities(advanced = false): Record<string, string[]> {
  const registry = useStore((s) => s.registry), devices = useStore((s) => s.devices), hidden = useStore((s) => s.prefs.hidden);
  const idsKey = useStore((s) => Object.keys(s.states).length);
  return useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const id of Object.keys(useStore.getState().states)) {
      if (!isPrimary(id, advanced)) continue;
      if (!advanced && isSegment(id)) continue;
      const area = areaOfEntity(id) || "_none";
      (out[area] ||= []).push(id);
    }
    for (const k of Object.keys(out)) out[k].sort();
    return out;
  }, [registry, devices, hidden, idsKey, advanced]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Ids of all dashboard-worthy entities in the given domains. */
export function useDomainIds(domains: string[]): string[] {
  const registry = useStore((s) => s.registry), hidden = useStore((s) => s.prefs.hidden);
  const idsKey = useStore((s) => Object.keys(s.states).length);
  return useMemo(() => Object.keys(useStore.getState().states).filter((id) => domains.includes(domainOf(id)) && isPrimary(id) && !isSegment(id)).sort(), [registry, hidden, idsKey, domains.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
}
