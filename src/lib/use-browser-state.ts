"use client";
// Stan zapisany w przeglądarce (imię z „Zaloguj jako…”, koszyk terminów), czytany przez useSyncExternalStore.
// Na serwerze zwraca wartość domyślną, więc nie ma rozjazdu przy hydratacji ani setState w useEffect.
import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { DatedRange } from "@/lib/slots";

const CHANGE = "lubsport-storage";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE, onChange);
  };
}

/** Imię zalogowanej osoby (klucz "imie" z ekranu startowego) albo null. */
export function useUserName(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => localStorage.getItem("imie"),
    () => null,
  );
}

/** Rola z „Zaloguj jako…” (klucz "rola": mieszkaniec | trener | dyrektor | operator) albo null. */
export function useRole(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => localStorage.getItem("rola"),
    () => null,
  );
}

/** Koszyk terminów jednego obiektu w sessionStorage: przetrwa zmianę tygodnia i odświeżenie strony. */
export function useCart(facilityId: string) {
  const key = `lubsport-koszyk:${facilityId}`;
  const raw = useSyncExternalStore(
    subscribe,
    () => sessionStorage.getItem(key) ?? "[]",
    () => "[]",
  );
  const items = useMemo<DatedRange[]>(() => {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [raw]);

  const setItems = useCallback(
    (next: DatedRange[]) => {
      if (next.length) sessionStorage.setItem(key, JSON.stringify(next));
      else sessionStorage.removeItem(key);
      window.dispatchEvent(new Event(CHANGE));
    },
    [key],
  );

  return [items, setItems] as const;
}
