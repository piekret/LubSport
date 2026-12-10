// Blokada dyrektora (S3): które rezerwacje odwołać i komu wysłać mail. Bez bazy, z testami. Właściciel: A.
// Importy względne, bo Vitest nie rozwiązuje aliasu `@/`.
import { collidesWithSchool, type DatedRange } from "./slots";
import { ACTIVE_STATUSES } from "./status";
import type { TimeBlock } from "./codes";

type Reservation = DatedRange & { id: number; status: string; accountId: number | null; price: number };

/** Odwołany termin w mailu: szkoła zawsze zwraca całą cenę (to samo trafia do `Reservation.refund`). */
export type CancelledItem = DatedRange & { refund: number };

/**
 * Rezerwacje do odwołania: aktywne (czekające na płatność i opłacone), które nachodzą na blokadę.
 * Stykające się z nią (koniec = początek) zostają. Wygasłe, anulowane i zakończone nie są ruszane.
 */
export function reservationsHitByBlock<R extends Reservation>(block: TimeBlock, reservations: readonly R[]): R[] {
  return reservations.filter(
    (r) => (ACTIVE_STATUSES as string[]).includes(r.status) && collidesWithSchool(r, [block]),
  );
}

/**
 * Jeden mail na konto: odwołane terminy pogrupowane po accountId, posortowane po godzinie.
 * Rezerwacje bez konta („Zaloguj jako…” w przeglądarce) i nieopłacone pomijamy: nie ma komu pisać
 * albo nie ma czego zwracać (nieopłacona po prostu znika z koszyka).
 */
export function cancellationRecipients(hit: readonly Reservation[]): { accountId: number; items: CancelledItem[] }[] {
  const byAccount = new Map<number, CancelledItem[]>();
  for (const r of hit) {
    if (r.accountId == null || r.status !== "OPLACONA") continue;
    const item = { date: r.date, from: r.from, to: r.to, refund: r.price };
    byAccount.set(r.accountId, [...(byAccount.get(r.accountId) ?? []), item]);
  }
  return [...byAccount].map(([accountId, items]) => ({
    accountId,
    items: items.sort((a, b) => a.date.localeCompare(b.date) || a.from.localeCompare(b.from)),
  }));
}
