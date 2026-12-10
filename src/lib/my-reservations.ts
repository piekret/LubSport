// „Moje rezerwacje” mieszkańca: logika bez bazy (serwer kształtuje odpowiedź, strona /moje dzieli ją na sekcje).
// Właściciel: A. Importy względne, bo Vitest nie rozwiązuje aliasu `@/`.
import { clockOf, type DatedRange } from "./slots";
import { RES } from "./status";

/** Jedna pozycja z GET /api/reservations?user=. */
export interface MyReservation {
  id: number;
  orderId: string | null;
  status: string;
  date: string;
  from: string;
  to: string;
  price: number;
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

export interface MyReservationGroups<T extends DatedRange & { status: string }> {
  /** Opłacone (z biletem) i czekające na płatność, od najbliższej. */
  upcoming: T[];
  /** Odwołane przez szkołę, termin jeszcze przed nami: mieszkaniec może wybrać inny. */
  cancelled: T[];
  /** Zakończone i odwołane, których termin minął, od najnowszej. */
  past: T[];
}

/**
 * Dzieli rezerwacje na sekcje strony /moje. Wygasłe (nieopłacone) pomijamy:
 * nigdy nie miały kodu, a termin wrócił do puli.
 */
export function groupMyReservations<T extends DatedRange & { status: string }>(
  items: readonly T[],
  now: Date,
): MyReservationGroups<T> {
  const asc = (a: T, b: T) => a.date.localeCompare(b.date) || a.from.localeCompare(b.from);
  const groups: MyReservationGroups<T> = { upcoming: [], cancelled: [], past: [] };

  for (const r of items) {
    const ended = hasEnded(r, now);
    if (r.status === RES.WYGASLA) continue;
    if (r.status === RES.ZAKONCZONA || ended) groups.past.push(r);
    else if (r.status === RES.ANULOWANA) groups.cancelled.push(r);
    else groups.upcoming.push(r); // OPLACONA, OCZEKUJE
  }

  groups.upcoming.sort(asc);
  groups.cancelled.sort(asc);
  groups.past.sort((a, b) => asc(b, a));
  return groups;
}
