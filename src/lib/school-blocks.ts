// Blokada dyrektora (S3): które rezerwacje odwołać i komu wysłać mail. Bez bazy, z testami. Właściciel: A.
// Importy względne, bo Vitest nie rozwiązuje aliasu `@/`.
import { collidesWithSchool, type DatedRange } from "./slots";
import { ACTIVE_STATUSES } from "./status";
import type { TimeBlock } from "./codes";

type Reservation = DatedRange & { id: number; status: string; accountId: number | null };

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
export function cancellationRecipients<R extends Reservation>(
  hit: readonly R[],
): { accountId: number; items: R[] }[] {
  const byAccount = new Map<number, R[]>();
  for (const r of hit) {
    if (r.accountId == null || r.status !== "OPLACONA") continue;
    byAccount.set(r.accountId, [...(byAccount.get(r.accountId) ?? []), r]);
  }
  return [...byAccount].map(([accountId, items]) => ({
    accountId,
    items: items.sort((a, b) => a.date.localeCompare(b.date) || a.from.localeCompare(b.from)),
  }));
}
