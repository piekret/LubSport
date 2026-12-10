// Obiekty z serwera + najbliższa wolna godzina każdego z nich (z siatki tygodnia).
import { nextFree } from "@shared/resident";
import { useCallback, useEffect, useState } from "react";
import { api, type Facility, type Slot } from "./api";

export interface FacilityWithNext extends Facility {
  next: Slot | null;
}

export function useFacilities() {
  const [data, setData] = useState<FacilityWithNext[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const list = await api<Facility[]>("/api/facilities");
      const now = new Date();
      const withNext = await Promise.all(
        list.map(async (f) => {
          const week = await api<Slot[]>(`/api/facilities/${f.id}/week`).catch(() => [] as Slot[]);
          return { ...f, next: nextFree(week, now) };
        }),
      );
      setData(withNext);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Nie udało się pobrać obiektów");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { data, error, reload: load };
}
