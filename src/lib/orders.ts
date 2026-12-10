// Zamówienie z kilku terminów: logika bez bazy (działa i na serwerze, i w przeglądarce).
// Serwer tworzy z tych bloków rezerwacje, a koszyk w siatce pokazuje je użytkownikowi przed płatnością.
import { toHHMM, toMin } from "./codes";
import { MAX_RANGE_MIN, type DatedRange } from "./slots";
import { RES, type ReservationStatus } from "./status";

/** Ile godzin (slotów z siatki) można wybrać w jednym zamówieniu. */
export const MAX_ORDER_SLOTS = 12;

const key = (r: DatedRange) => `${r.date} ${r.from} ${r.to}`;

/**
 * Łączy wybrane sloty w bloki: sąsiednie godziny tego samego dnia stają się jedną rezerwacją
 * (jeden PIN na cały blok). Blok ma najwyżej 4 h, bo dłuższego okna kłódka nie rozpozna.
 * Duplikaty są pomijane, wynik jest posortowany po dacie i godzinie.
 */
export function mergeSlots(slots: readonly DatedRange[]): DatedRange[] {
  const unique = [...new Map(slots.map((s) => [key(s), s])).values()];
  unique.sort((a, b) => a.date.localeCompare(b.date) || toMin(a.from) - toMin(b.from));

  const blocks: DatedRange[] = [];
  for (const s of unique) {
    const last = blocks.at(-1);
    const joins =
      last &&
      last.date === s.date &&
      last.to === s.from &&
      toMin(s.to) - toMin(last.from) <= MAX_RANGE_MIN;
    if (joins) last.to = s.to;
    else blocks.push({ date: s.date, from: s.from, to: s.to });
  }
  return blocks;
}

/** Czy dwa przedziały z listy na siebie nachodzą (np. ktoś wysłał 17:00–19:00 i 18:00–19:00). */
export function hasInternalOverlap(ranges: readonly DatedRange[]): boolean {
  const sorted = [...ranges].sort((a, b) => a.date.localeCompare(b.date) || toMin(a.from) - toMin(b.from));
  return sorted.some((r, i) => i > 0 && sorted[i - 1].date === r.date && toMin(r.from) < toMin(sorted[i - 1].to));
}

/** Długość bloku w godzinach (do ceny). */
export function hoursOf(r: DatedRange): number {
  return (toMin(r.to) - toMin(r.from)) / 60;
}

/**
 * Status całego zamówienia z jego rezerwacji:
 * - OCZEKUJE, dopóki choć jedna czeka na płatność (płacimy wszystkie naraz),
 * - WYGASLA, gdy wszystkie wygasły (nic nie zostało opłacone),
 * - OPLACONA, gdy zostało coś opłaconego (pojedyncze terminy mogą być potem ANULOWANA lub ZAKONCZONA).
 */
export function orderStatus(statuses: readonly string[]): "OCZEKUJE" | "OPLACONA" | "WYGASLA" | "ANULOWANA" {
  if (statuses.some((s) => s === RES.OCZEKUJE)) return RES.OCZEKUJE;
  if (statuses.every((s) => s === RES.WYGASLA)) return RES.WYGASLA;
  if (statuses.every((s) => s === RES.ANULOWANA)) return RES.ANULOWANA;
  return RES.OPLACONA;
}

/** Czy rezerwacja ma ważny bilet do pokazania. */
export function hasTicket(status: ReservationStatus | string): boolean {
  return status === RES.OPLACONA || status === RES.ZAKONCZONA;
}

/** "17:00" + 60 min → "18:00": koniec slotu z siatki. */
export function slotEnd(from: string, minutes = 60): string {
  return toHHMM(toMin(from) + minutes);
}
