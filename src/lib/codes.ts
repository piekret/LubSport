// Moduł kodów (docs/KROK_PO_KROKU.md, Załącznik A). Właściciel: C.
// Ten sam kod działa na serwerze i w symulatorze kłódki w przeglądarce.
// Używamy @noble/hashes, a NIE crypto.subtle: na tablecie otwartym przez
// http://192.168… crypto.subtle nie istnieje (działa tylko na https/localhost).
import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";

export type CodeType = "jednorazowy" | "serwis";

export interface TimeBlock {
  weekday?: number | null;
  date?: string | null;
  from: string;
  to: string;
}
export interface SeriesCode {
  pin: string;
  weekdays: number[];
  from: string;
  to: string;
  validFrom: string;
  validTo: string;
}

const STEP = 15; // okna co 15 minut
const MAX_LEN = 4 * 60; // maks. 4h

export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
export const toHHMM = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
export const toDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const weekday = (d: Date) => ((d.getDay() + 6) % 7) + 1; // 1=pon … 7=nd

export function generatePin(
  secret: string,
  facilityId: string,
  date: string,
  from: string,
  to: string,
  type: CodeType,
): string {
  const msg = `${facilityId}|${date}|${from}|${to}|${type}`;
  const mac = hmac(sha256, utf8ToBytes(secret), utf8ToBytes(msg));
  const num = ((mac[0] << 24) | (mac[1] << 16) | (mac[2] << 8) | mac[3]) >>> 0;
  return String(num % 1_000_000).padStart(6, "0");
}

export function isSchoolTime(now: Date, blocks: TimeBlock[]): boolean {
  const d = toDate(now),
    wd = weekday(now),
    t = now.getHours() * 60 + now.getMinutes();
  return blocks.some(
    (b) =>
      (b.date === d || (b.weekday != null && b.weekday === wd)) &&
      t >= toMin(b.from) &&
      t < toMin(b.to),
  );
}

export type VerifyResult =
  | { ok: true; type: CodeType | "cykliczny"; window: string }
  | { ok: false; reason: string };

export function verifyPin(p: {
  secret: string;
  facilityId: string;
  pin: string;
  now: Date;
  schoolBlocks: TimeBlock[];
  series: SeriesCode[];
  revoked: string[];
}): VerifyResult {
  const date = toDate(p.now);
  const t = p.now.getHours() * 60 + p.now.getMinutes();
  const school = isSchoolTime(p.now, p.schoolBlocks);

  if (p.revoked.includes(p.pin)) return { ok: false, reason: "Kod unieważniony" };

  // 1) kod cykliczny (trener)
  const s = p.series.find((x) => x.pin === p.pin);
  if (s) {
    const inDates = date >= s.validFrom && date <= s.validTo;
    const inDay = s.weekdays.includes(weekday(p.now));
    const inHours = t >= toMin(s.from) && t < toMin(s.to);
    if (school) return { ok: false, reason: "Trwają lekcje" };
    return inDates && inDay && inHours
      ? { ok: true, type: "cykliczny", window: `${s.from}–${s.to}` }
      : { ok: false, reason: "Poza godzinami klubu" };
  }

  // 2) kody HMAC: sprawdź wszystkie okna obejmujące "teraz"
  const firstStart = Math.max(0, Math.floor(t / STEP) * STEP - MAX_LEN + STEP);
  // Pierwszy koniec okna: najbliższa wielokrotność STEP większa niż "teraz".
  // (Wersja z planu startowała od t+1, co przy t na pełnym kwadransie, np. 10:15,
  // dawało niewyrównane okna i kod nie był rozpoznawany.)
  const firstEnd = (Math.floor(t / STEP) + 1) * STEP;
  for (let from = firstStart; from <= t; from += STEP) {
    for (let to = Math.max(from + STEP, firstEnd); to <= Math.min(from + MAX_LEN, 24 * 60); to += STEP) {
      for (const type of ["jednorazowy", "serwis"] as const) {
        if (generatePin(p.secret, p.facilityId, date, toHHMM(from), toHHMM(to), type) === p.pin) {
          if (school && type !== "serwis") return { ok: false, reason: "Trwają lekcje" }; // bezpiecznik dyrektora
          return { ok: true, type, window: `${toHHMM(from)}–${toHHMM(to)}` };
        }
      }
    }
  }
  return { ok: false, reason: "Kod nieważny" };
}

/** Godziny, w których można rezerwować obiekt (jak DAY_START/DAY_END w slots.ts). */
const OPEN_FROM = 6 * 60;
const OPEN_TO = 22 * 60;

/**
 * Gdy kod nie pasuje do „teraz”: na jaki termin rezerwacji jest wydany? Kłódka sprawdza to sama (offline),
 * żeby zamiast „Kod nieważny” powiedzieć „Kod na pt 11.12, 15:00–18:00”. Szuka od dziś, potem kolejne dni
 * i na końcu dni wcześniejsze. Tylko kody rezerwacji (nie serwisowe), w godzinach otwarcia, okna do 4 h.
 * Kosztuje ok. 1 000 HMAC na dzień, dlatego wołamy to tylko po nieudanej próbie.
 */
export function findPinWindow(p: {
  secret: string;
  facilityId: string;
  pin: string;
  around: Date;
  daysAhead?: number;
  daysBack?: number;
}): { date: string; from: string; to: string } | null {
  const ahead = p.daysAhead ?? 7;
  const back = p.daysBack ?? 1;
  const offsets = [...Array(ahead + 1).keys(), ...Array.from({ length: back }, (_, i) => -(i + 1))];
  for (const offset of offsets) {
    const d = new Date(p.around);
    d.setDate(d.getDate() + offset);
    const date = toDate(d);
    for (let from = OPEN_FROM; from < OPEN_TO; from += STEP) {
      for (let to = from + STEP; to <= Math.min(from + MAX_LEN, OPEN_TO); to += STEP) {
        if (generatePin(p.secret, p.facilityId, date, toHHMM(from), toHHMM(to), "jednorazowy") === p.pin) {
          return { date, from: toHHMM(from), to: toHHMM(to) };
        }
      }
    }
  }
  return null;
}
