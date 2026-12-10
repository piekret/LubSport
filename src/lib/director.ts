// Logika panelu dyrektora (bez UI): streszczenie planu szkoły i podgląd kolizji. Właściciel: C (ekran B).
// Importy względne, bo Vitest nie rozwiązuje aliasu `@/`.
import { toDate, toHHMM, toMin, weekday } from "./codes";
import { overlaps, type Slot } from "./slots";

export interface Block {
  id: number;
  facilityId: string;
  weekday: number | null;
  date: string | null;
  from: string;
  to: string;
  reason: string;
}

const WEEKDAY_SHORT = ["pn", "wt", "śr", "cz", "pt", "sb", "nd"];

/** [1,2,3,4,5] → "pn–pt", [1,3,5] → "pn, śr, pt", [3] → "śr". */
export function weekdaysLabel(days: number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  const runs: number[][] = [];
  for (const d of sorted) {
    const last = runs[runs.length - 1];
    if (last && d === last[last.length - 1] + 1) last.push(d);
    else runs.push([d]);
  }
  return runs
    .map((r) =>
      r.length >= 3
        ? `${WEEKDAY_SHORT[r[0] - 1]}–${WEEKDAY_SHORT[r[r.length - 1] - 1]}`
        : r.map((d) => WEEKDAY_SHORT[d - 1]).join(", "),
    )
    .join(", ");
}

/** Napis w kalendarzu dla cotygodniowego planu szkoły: „Zajęte” zamiast „Lekcje” (inne powody, np. SKS, bez zmian). */
export function weeklyLabel(reason: string): string {
  return reason.trim().toLowerCase() === "lekcje" ? "Zajęte" : reason;
}

/** Bloki cotygodniowe zgrupowane po godzinach i powodzie: „pn–pt 08:00–15:00 Lekcje”. */
export function weeklyPlan(blocks: Block[]): { days: string; from: string; to: string; reason: string }[] {
  const groups = new Map<string, { days: number[]; from: string; to: string; reason: string }>();
  for (const b of blocks) {
    if (b.weekday == null) continue;
    const key = `${b.from}|${b.to}|${b.reason}`;
    const g = groups.get(key) ?? { days: [], from: b.from, to: b.to, reason: b.reason };
    g.days.push(b.weekday);
    groups.set(key, g);
  }
  return [...groups.values()]
    .sort((a, b) => Math.min(...a.days) - Math.min(...b.days) || a.from.localeCompare(b.from))
    .map((g) => ({ days: weekdaysLabel(g.days), from: g.from, to: g.to, reason: weeklyLabel(g.reason) }));
}

/** Jednorazowe blokady od dziś, od najbliższej. */
export function upcomingEvents(blocks: Block[], today: string): Block[] {
  return blocks
    .filter((b): b is Block & { date: string } => b.date != null && b.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.from.localeCompare(b.from));
}

/**
 * Które godziny w zakresie [from, to) danego dnia są już zajęte (rezerwacja albo klub)?
 * Zwraca zlepione przedziały, np. [{from:"10:00", to:"12:00"}]. Godziny szkoły pomijamy: już są zablokowane.
 */
export function busyInRange(slots: Slot[], date: string, from: string, to: string): { from: string; to: string }[] {
  const hits = slots
    .filter((s) => s.date === date && s.state === "zajety" && overlaps(s.from, s.to, from, to))
    .map((s) => ({ from: toMin(s.from), to: toMin(s.to) }))
    .sort((a, b) => a.from - b.from);
  const merged: { from: number; to: number }[] = [];
  for (const h of hits) {
    const last = merged[merged.length - 1];
    if (last && h.from <= last.to) last.to = Math.max(last.to, h.to);
    else merged.push({ ...h });
  }
  return merged.map((m) => ({ from: toHHMM(m.from), to: toHHMM(m.to) }));
}

/** Najbliższa sobota po `today` (domyślna data dnia otwartego). */
export function nextSaturday(today: Date): Date {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  d.setDate(d.getDate() + (((6 - d.getDay() + 7) % 7) || 7));
  return d;
}

/** Czy każda godzina z zakresu jest już zajęta przez szkołę (np. tuż po dodaniu tej samej blokady)? */
export function alreadyBlocked(slots: Slot[], date: string, from: string, to: string): boolean {
  const inRange = slots.filter((s) => s.date === date && overlaps(s.from, s.to, from, to));
  return inRange.length > 0 && inRange.every((s) => s.state === "szkola");
}

/** Siatka miesiąca od poniedziałku: pełne tygodnie (5 albo 6 wierszy) jako daty "YYYY-MM-DD". */
export function monthGrid(year: number, month: number): string[][] {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - ((first.getDay() + 6) % 7));
  const last = new Date(year, month + 1, 0);
  const weeks: string[][] = [];
  const d = new Date(start);
  while (d <= last) {
    const week: string[] = [];
    for (let i = 0; i < 7; i++) {
      week.push(toDate(d));
      d.setDate(d.getDate() + 1);
    }
    weeks.push(week);
  }
  return weeks;
}

/** Ile godzin dnia jest zarezerwowanych, a ile zajmuje szkoła. */
export function daySummary(slots: Slot[], date: string): { booked: number; school: number } {
  let booked = 0;
  let school = 0;
  for (const s of slots) {
    if (s.date !== date) continue;
    if (s.state === "zajety") booked++;
    else if (s.state === "szkola") school++;
  }
  return { booked, school };
}

/**
 * Wybór godzin kliknięciami: pierwsze kliknięcie zaznacza jedną godzinę, drugie rozciąga zakres
 * do klikniętej godziny, trzecie zaczyna od nowa. Godziny to początki slotów, np. "09:00".
 */
export function pickHours(
  current: { from: string; to: string; anchor: string | null } | null,
  hour: string,
  slotMin = 60,
): { from: string; to: string; anchor: string | null } {
  const end = (h: string) => toHHMM(toMin(h) + slotMin);
  if (!current || current.anchor === null) return { from: hour, to: end(hour), anchor: hour };
  const a = current.anchor;
  return hour < a ? { from: hour, to: end(a), anchor: null } : { from: a, to: end(hour), anchor: null };
}

/** Poniedziałek tygodnia, w którym jest `date`. */
export function weekStartOf(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - ((dt.getDay() + 6) % 7));
  return toDate(dt);
}

export type RunKind = "lekcje" | "wydarzenie" | "rezerwacja";

export interface Run {
  kind: RunKind;
  label: string;
  from: string;
  to: string;
  /** Indeks pierwszej godziny w dniu (0 = 06:00) i liczba godzin: do ułożenia w siatce. */
  start: number;
  length: number;
  /** Jednorazowa blokada, którą można odblokować. */
  block?: Block;
}

/**
 * Sklejone bloki jednego dnia do narysowania w planie: lekcje (stały plan), wydarzenia (jednorazowe blokady)
 * i rezerwacje. Wolne godziny pomijamy. `slots` to godziny tego dnia w kolejności, jak z API tygodnia.
 */
export function dayRuns(slots: Slot[], blocks: Block[], date: string): Run[] {
  const wd = weekday(new Date(date + "T12:00"));
  const runs: Run[] = [];
  slots.forEach((s, i) => {
    let kind: RunKind | null = null;
    let label = "";
    let block: Block | undefined;
    if (s.state === "szkola") {
      block = blocks.find((b) => b.date === date && overlaps(b.from, b.to, s.from, s.to));
      if (block) {
        kind = "wydarzenie";
        label = block.reason;
      } else {
        kind = "lekcje";
        const weekly = blocks.find((b) => b.weekday === wd && overlaps(b.from, b.to, s.from, s.to));
        label = weekly ? weeklyLabel(weekly.reason) : "Zajęte";
      }
    } else if (s.state === "zajety") {
      kind = "rezerwacja";
      label = "Rezerwacja";
    }
    if (!kind) return;
    const last = runs[runs.length - 1];
    if (last && last.kind === kind && last.label === label && last.block?.id === block?.id && last.start + last.length === i) {
      last.length++;
      last.to = s.to;
    } else {
      runs.push({ kind, label, from: s.from, to: s.to, start: i, length: 1, block });
    }
  });
  return runs;
}
