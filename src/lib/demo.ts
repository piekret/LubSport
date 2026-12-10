// Daty pod demo dla seeda (bez bazy). Właściciel: A.
// Importy względne: plik czyta też prisma/seed.ts uruchamiany przez tsx.
import { toDate, weekday } from "./codes";
import { addDays, isValidDate, parseDate } from "./slots";

/**
 * Dzień demo: DEMO_DATE z .env ("YYYY-MM-DD") albo dziś.
 * Zła wartość to błąd, a nie ciche „dziś”: lepiej, żeby seed padł przed demo niż w jego trakcie.
 */
export function demoDate(raw: string | undefined, today: Date): string {
  const value = raw?.trim();
  if (!value) return toDate(today);
  if (!isValidDate(value)) throw new Error(`DEMO_DATE="${value}": oczekiwano daty YYYY-MM-DD`);
  return value;
}

/** Najbliższa sobota po danym dniu (jeśli to sobota, to ta za tydzień). */
export function nextSaturdayAfter(date: string): string {
  const days = (6 - weekday(parseDate(date)) + 7) % 7 || 7;
  return addDays(date, days);
}

/**
 * Rezerwacje Anny do pokazania odwołania ze zwrotem (S8), liczone od dnia demo:
 * - `partial`: jutro 07:00–08:00. Prezentacja wieczorem w dniu demo to ok. 10–14 h przed startem,
 *   więc zwrot jest częściowy. Przed 8:00, bo w dni robocze od 8 do 15 obiekt należy do szkoły.
 * - `full`: pojutrze 18:00–19:00, czyli ponad 24 h przed startem: zwrot 100%.
 */
export function demoCancelSlots(demoDay: string) {
  return {
    partial: { date: addDays(demoDay, 1), from: "07:00", to: "08:00" },
    full: { date: addDays(demoDay, 2), from: "18:00", to: "19:00" },
  };
}
