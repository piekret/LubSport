import { toDate } from "@shared/codes";

const DAY = ["nd", "pn", "wt", "śr", "cz", "pt", "sb"];
const DAY_LONG = ["niedziela", "poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota"];

export const parseDay = (date: string) => new Date(`${date}T12:00:00`);

/** „dziś”, „jutro”, „sob 12.12”. */
export function dayLabel(date: string, now = new Date()): string {
  const today = toDate(now);
  const tomorrow = toDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  if (date === today) return "dziś";
  if (date === tomorrow) return "jutro";
  const d = parseDay(date);
  return `${DAY[d.getDay()]} ${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export const weekdayShort = (date: string) => DAY[parseDay(date).getDay()];
export const weekdayLong = (date: string) => DAY_LONG[parseDay(date).getDay()];
export const dayOfMonth = (date: string) => String(parseDay(date).getDate());

export const zl = (n: number) => `${n} zł`;
export const spacedPin = (pin: string) => `${pin.slice(0, 3)} ${pin.slice(3)}`;

export function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return `${n} ${one}`;
  const d = n % 10;
  const dd = n % 100;
  return `${n} ${d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? few : many}`;
}
