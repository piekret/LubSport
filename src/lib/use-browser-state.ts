"use client";
// Stan zapisany w przeglądarce (koszyk terminów), czytany przez useSyncExternalStore.
// Zalogowane konto nie jest już tutaj: to sesja Auth.js (src/lib/use-account.ts).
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
