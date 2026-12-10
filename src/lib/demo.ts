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
