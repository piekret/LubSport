// „Moje rezerwacje” mieszkańca: logika bez bazy (serwer kształtuje odpowiedź, strona /moje dzieli ją na sekcje).
// Właściciel: A. Importy względne, bo Vitest nie rozwiązuje aliasu `@/`.
import { clockOf, type DatedRange } from "./slots";
import { CANCELLED_BY, RES } from "./status";

/** Jedna pozycja z GET /api/me (strona /moje). */
export interface MyReservation {
  id: number;
  orderId: string | null;
  status: string;
  date: string;
  from: string;
  to: string;
  price: number;
  /** zł zwrócone przy odwołaniu (szkoła: całość, mieszkaniec: wg src/lib/refund.ts) */
  refund?: number | null;
  /** SZKOLA | MIESZKANIEC; pusty przy starszych odwołaniach szkoły */
  cancelledBy?: string | null;
  /** Tylko przy OPLACONA: anulowany kod jest unieważniony, a po terminie niepotrzebny. */
  pin: string | null;
  facility: { id: string; name: string; locks: { id: string; name: string }[] };
}

/** Wiersz z bazy z dołączonym obiektem (bez `secret`). */
export interface MyReservationRow extends DatedRange {
  id: number;
  orderId: string | null;
  status: string;
  price: number;
  pin: string | null;
  facility: { id: string; name: string; locks: { id: string; name: string }[] };
}

/** Kształt odpowiedzi API. PIN tylko przy opłaconej rezerwacji. */
export function toMyReservation(r: MyReservationRow): MyReservation {
  return {
    id: r.id,
    orderId: r.orderId,
    status: r.status,
    date: r.date,
    from: r.from,
    to: r.to,
    price: r.price,
    pin: r.status === RES.OPLACONA ? r.pin : null,
    facility: { id: r.facility.id, name: r.facility.name, locks: r.facility.locks },
  };
}

/** Czy termin już się skończył (koniec ≤ teraz). */
export function hasEnded(range: DatedRange, now: Date): boolean {
  const { date, time } = clockOf(now);
  return range.date < date || (range.date === date && range.to <= time);
}

export interface MyReservationGroups<T extends DatedRange & { status: string; cancelledBy?: string | null }> {
  /** Opłacone (z biletem) i czekające na płatność, od najbliższej. */
  upcoming: T[];
  /** Odwołane przez szkołę, termin jeszcze przed nami: mieszkaniec może wybrać inny. */
  cancelled: T[];
  /** Zakończone, odwołane przez mieszkańca i odwołane, których termin minął, od najnowszej. */
  past: T[];
}

/**
 * Dzieli rezerwacje na sekcje strony /moje. Wygasłe (nieopłacone) pomijamy:
 * nigdy nie miały kodu, a termin wrócił do puli.
 */
export function groupMyReservations<T extends DatedRange & { status: string; cancelledBy?: string | null }>(
  items: readonly T[],
  now: Date,
): MyReservationGroups<T> {
  const asc = (a: T, b: T) => a.date.localeCompare(b.date) || a.from.localeCompare(b.from);
  const groups: MyReservationGroups<T> = { upcoming: [], cancelled: [], past: [] };

  for (const r of items) {
    const ended = hasEnded(r, now);
    if (r.status === RES.WYGASLA) continue;
    if (r.status === RES.ZAKONCZONA || ended) groups.past.push(r);
    // Odwołana przez mieszkańca: sam zdecydował, więc trafia do historii, a nie do „Odwołane przez szkołę”.
    else if (r.status === RES.ANULOWANA) (r.cancelledBy === CANCELLED_BY.MIESZKANIEC ? groups.past : groups.cancelled).push(r);
    else groups.upcoming.push(r); // OPLACONA, OCZEKUJE
  }

  groups.upcoming.sort(asc);
  groups.cancelled.sort(asc);
  groups.past.sort((a, b) => asc(b, a));
  return groups;
}
