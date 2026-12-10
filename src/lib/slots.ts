// Sloty tygodnia i wykrywanie kolizji. Właściciel: A.
// Czysta logika bez bazy: dane z Prismy podaje route handler, dzięki czemu wszystko da się testować.
import { toDate, toHHMM, toMin, weekday, type TimeBlock } from "./codes";

export type SlotState = "szkola" | "wolny" | "zajety";

export interface Slot {
  date: string; // "YYYY-MM-DD"
  from: string; // "HH:MM"
  to: string; // "HH:MM"
  state: SlotState;
}

/** Przedział rezerwacji: wystarczą data i godziny. */
export interface DatedRange {
  date: string;
  from: string;
  to: string;
}

export const DAY_START = "06:00";
export const DAY_END = "22:00";
export const SLOT_MIN = 60;
export const WEEK_DAYS = 7;

/** Czy przedziały [aFrom, aTo) i [bFrom, bTo) na siebie nachodzą. Stykające się końcami nie kolidują. */
export function overlaps(aFrom: string, aTo: string, bFrom: string, bTo: string): boolean {
  return toMin(aFrom) < toMin(bTo) && toMin(bFrom) < toMin(aTo);
}

/** "YYYY-MM-DD" → Date o północy czasu lokalnego (bez przesunięć UTC). */
export function parseDate(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Data przesunięta o n dni, jako "YYYY-MM-DD". */
export function addDays(date: string, n: number): string {
  const d = parseDate(date);
  d.setDate(d.getDate() + n);
  return toDate(d);
}

/** Czy blokada szkolna obowiązuje w danym dniu (po dacie albo dniu tygodnia). */
export function blockAppliesOn(block: TimeBlock, date: string): boolean {
  return block.date === date || (block.weekday != null && block.weekday === weekday(parseDate(date)));
}

/** Kolizja przedziału z planem szkoły (bezpiecznik dyrektora po stronie serwera). */
export function collidesWithSchool(range: DatedRange, blocks: TimeBlock[]): boolean {
  return blocks.some((b) => blockAppliesOn(b, range.date) && overlaps(range.from, range.to, b.from, b.to));
}

/** Kolizja przedziału z innymi rezerwacjami (podaj tylko aktywne: OCZEKUJE / OPLACONA). */
export function collidesWithReservations(range: DatedRange, reservations: DatedRange[]): boolean {
  return reservations.some((r) => r.date === range.date && overlaps(range.from, range.to, r.from, r.to));
}

/** Sloty 1h od 06:00 do 22:00 na 7 dni od `start`. Szkoła ma pierwszeństwo przed rezerwacją. */
export function buildWeek(start: string, blocks: TimeBlock[], reservations: DatedRange[]): Slot[] {
  const slots: Slot[] = [];
  for (let day = 0; day < WEEK_DAYS; day++) {
    const date = addDays(start, day);
    for (let t = toMin(DAY_START); t + SLOT_MIN <= toMin(DAY_END); t += SLOT_MIN) {
      const range = { date, from: toHHMM(t), to: toHHMM(t + SLOT_MIN) };
      const state: SlotState = collidesWithSchool(range, blocks)
        ? "szkola"
        : collidesWithReservations(range, reservations)
          ? "zajety"
          : "wolny";
      slots.push({ ...range, state });
    }
  }
  return slots;
}

/** Walidacja formatu "YYYY-MM-DD" (prawdziwa data kalendarzowa). */
export function isValidDate(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && toDate(parseDate(s)) === s;
}

/** Walidacja formatu "HH:MM" (00:00–24:00). */
export function isValidTime(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{2}:\d{2}$/.test(s)) return false;
  const [h, m] = s.split(":").map(Number);
  return m < 60 && (h < 24 || (h === 24 && m === 0));
}
