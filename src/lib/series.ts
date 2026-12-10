// Serie klubowe (kod cykliczny trenera, S4). Właściciel: A.
// Czysta logika bez bazy, żeby dało się ją testować.
import type { TimeBlock } from "./codes";
import { isValidDate, isValidTime, overlaps, parseWeekdays, type SeriesRange } from "./slots";

export interface SeriesInput {
  facilityId: string;
  clubName: string;
  weekdays: number[];
  from: string;
  to: string;
  validFrom: string;
  validTo: string;
}

/** Sprawdza dane z formularza. Zwraca gotową serię albo komunikat błędu. */
export function parseSeriesInput(body: unknown): { ok: true; value: SeriesInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Nieprawidłowe dane" };
  const b = body as Record<string, unknown>;
  const facilityId = typeof b.facilityId === "string" ? b.facilityId : "";
  const clubName = typeof b.clubName === "string" ? b.clubName.trim() : "";
  if (!facilityId) return { ok: false, error: "Brak obiektu" };
  if (!clubName) return { ok: false, error: "Podaj nazwę klubu" };

  // Dni tygodnia: [2, 4] albo "2,4" (jak w bazie).
  const raw = Array.isArray(b.weekdays) ? b.weekdays.join(",") : typeof b.weekdays === "string" ? b.weekdays : "";
  const weekdays = [...new Set(parseWeekdays(raw))].sort((x, y) => x - y);
  if (weekdays.length === 0) return { ok: false, error: "Wybierz co najmniej jeden dzień tygodnia (1=pon … 7=nd)" };

  const { from, to, validFrom, validTo } = b;
  if (!isValidTime(from) || !isValidTime(to)) return { ok: false, error: "Nieprawidłowa godzina, oczekiwano HH:MM" };
  if (from >= to) return { ok: false, error: "Godzina końca musi być późniejsza niż początku" };
  if (!isValidDate(validFrom) || !isValidDate(validTo)) {
    return { ok: false, error: "Nieprawidłowy okres ważności, oczekiwano YYYY-MM-DD" };
  }
  if (validFrom > validTo) return { ok: false, error: "Koniec ważności musi być po początku" };

  return { ok: true, value: { facilityId, clubName, weekdays, from, to, validFrom, validTo } };
}

/** Czy seria w któryś swój dzień nachodzi na cotygodniowe lekcje. (Jednorazowe blokady i tak odrzuci kłódka.) */
export function seriesCollidesWithSchool(s: SeriesRange, blocks: TimeBlock[]): boolean {
  return blocks.some(
    (b) => b.weekday != null && s.weekdays.includes(b.weekday) && overlaps(s.from, s.to, b.from, b.to),
  );
}

/** Czy dwie serie na tym samym obiekcie zajmują ten sam dzień i godziny w nakładających się okresach. */
export function seriesOverlap(a: SeriesRange, b: SeriesRange): boolean {
  return (
    a.validFrom <= b.validTo &&
    b.validFrom <= a.validTo &&
    a.weekdays.some((d) => b.weekdays.includes(d)) &&
    overlaps(a.from, a.to, b.from, b.to)
  );
}

/**
 * Losowy 6-cyfrowy PIN, różny od już używanych na obiekcie.
 * `random(n)` zwraca liczbę całkowitą z [0, n), na serwerze z node:crypto (do testów można podstawić własną).
 */
export function uniquePin(taken: Iterable<string>, random: (n: number) => number): string {
  const used = new Set(taken);
  for (let i = 0; i < 1000; i++) {
    const pin = String(random(1_000_000)).padStart(6, "0");
    if (!used.has(pin)) return pin;
  }
  throw new Error("Nie udało się wylosować unikalnego PIN-u");
}
