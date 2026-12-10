// Logika ekranu trenera (bez UI): najbliższe treningi z serii klubowej. Właściciel: C (ekran B).
// Importy względne, bo Vitest nie rozwiązuje aliasu `@/`.
import { toDate, toMin, weekday } from "./codes";
import { addDays, overlaps, parseDate } from "./slots";

export interface CoachSeries {
  weekdays: number[]; // 1=pon … 7=nd
  from: string;
  to: string;
  validFrom: string;
  validTo: string;
}

/** Jednorazowe wydarzenie szkoły (SchoolBlock z datą). Cotygodniowe lekcje nie kolidują z serią z definicji. */
export interface SchoolEvent {
  date: string | null;
  from: string;
  to: string;
  reason: string;
}

export type SessionState = "trwa" | "nadchodzi" | "odwolany";

export interface Session {
  date: string;
  from: string;
  to: string;
  state: SessionState;
  /** Powód odwołania (nazwa wydarzenia szkoły), gdy state === "odwolany". */
  reason?: string;
}

/** Kolejne treningi od teraz (bez tych, które już się skończyły), najwyżej `count`, tylko w okresie ważności serii. */
export function upcomingSessions(
  s: CoachSeries,
  events: SchoolEvent[],
  now: Date,
  count = 4,
): Session[] {
  const out: Session[] = [];
  const today = toDate(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  let date = today < s.validFrom ? s.validFrom : today;
  // Rok to górna granica pętli: seria z pustą listą dni nie zawiesi strony.
  for (
    let i = 0;
    i < 366 && out.length < count && date <= s.validTo;
    i++, date = addDays(date, 1)
  ) {
    if (!s.weekdays.includes(weekday(parseDate(date)))) continue;
    if (date === today && toMin(s.to) <= nowMin) continue;
    const clash = events.find(
      (e) => e.date === date && overlaps(e.from, e.to, s.from, s.to),
    );
    const running = date === today && toMin(s.from) <= nowMin;
    out.push({
      date,
      from: s.from,
      to: s.to,
      state: clash ? "odwolany" : running ? "trwa" : "nadchodzi",
      ...(clash ? { reason: clash.reason } : {}),
    });
  }
  return out;
}

/** Ile tygodni zostało do końca ważności kodu (0, gdy kończy się w tym tygodniu albo już minął). */
export function weeksLeft(validTo: string, now: Date): number {
  const ms = parseDate(validTo).getTime() - parseDate(toDate(now)).getTime();
  return Math.max(0, Math.floor(ms / (7 * 24 * 3600 * 1000)));
}

const PLURAL = [
  "poniedziałki",
  "wtorki",
  "środy",
  "czwartki",
  "piątki",
  "soboty",
  "niedziele",
];

/** [2, 4] → "wtorki i czwartki", [1, 3, 5] → "poniedziałki, środy i piątki". */
export function weekdaysPlural(days: number[]): string {
  const names = [...new Set(days)]
    .sort((a, b) => a - b)
    .map((d) => PLURAL[d - 1]);
  return names.length > 1
    ? `${names.slice(0, -1).join(", ")} i ${names[names.length - 1]}`
    : (names[0] ?? "");
}
