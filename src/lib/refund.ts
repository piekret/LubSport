// Zwrot przy odwołaniu opłaconej rezerwacji. Czysta logika: używa jej serwer (POST …/cancel)
// i aplikacja mobilna (podgląd i wykres przed potwierdzeniem). Bez importów serwerowych.
//
// Zasada:
// - co najmniej 24 h przed startem: zwrot 100%,
// - później opłata rośnie z każdą rozpoczętą godziną i to coraz szybciej:
//   10% zaraz po przekroczeniu 24 h, ok. 35% na 12 h przed, 59% na 5 h przed, 75% na godzinę przed,
//   80% w ostatniej godzinie (zwrot zawsze co najmniej 20%),
// - po starcie rezerwacji nie da się jej odwołać.

export const FREE_CANCEL_HOURS = 24;
export const MIN_FEE_PERCENT = 10;
export const MAX_FEE_PERCENT = 80;

const HOUR_MS = 3_600_000;

/** Początek rezerwacji w czasie lokalnym ("YYYY-MM-DD", "HH:MM"). */
export function startOf(date: string, from: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = from.split(":").map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0);
}

/**
 * Opłata w % dla `hoursLeft` pełnych godzin do startu (0 = ostatnia godzina).
 * Krzywa 10 + 30x + 40x², gdzie x to część ostatniej doby, która już minęła:
 * każda godzina podnosi opłatę o co najmniej 1 pkt, a pod koniec o ok. 4–5 pkt.
 */
export function feePercentFor(hoursLeft: number): number {
  if (hoursLeft >= FREE_CANCEL_HOURS) return 0;
  const h = Math.max(0, Math.floor(hoursLeft));
  const x = (FREE_CANCEL_HOURS - h) / FREE_CANCEL_HOURS; // 1/24 … 1
  const span = MAX_FEE_PERCENT - MIN_FEE_PERCENT;
  return Math.round(MIN_FEE_PERCENT + span * (0.43 * x + 0.57 * x * x));
}

export type RefundQuote =
  | {
      ok: true;
      price: number;
      feePercent: number;
      refundPercent: number;
      fee: number;
      refund: number;
      /** Pełne godziny do startu (null, gdy ≥ 24 h i zwrot jest pełny). */
      hoursLeft: number | null;
      /** Kiedy zwrot spadnie następny raz (null, gdy już nie spadnie). */
      nextDropAt: Date | null;
      /** Ile procent zwrotu będzie po najbliższym spadku. */
      nextRefundPercent: number | null;
    }
  | { ok: false; reason: "started"; message: string };

export function quoteRefund(price: number, start: Date, now: Date): RefundQuote {
  const msLeft = start.getTime() - now.getTime();
  if (msLeft <= 0) return { ok: false, reason: "started", message: "Rezerwacja już trwa albo się skończyła" };

  const hoursExact = msLeft / HOUR_MS;
  const free = hoursExact >= FREE_CANCEL_HOURS;
  const hoursLeft = free ? null : Math.floor(hoursExact);
  const feePercent = free ? 0 : feePercentFor(hoursExact);
  const refund = Math.round((price * (100 - feePercent)) / 100);

  // Następny spadek: przekroczenie 24 h albo kolejnej pełnej godziny. W ostatniej godzinie już nic nie spada.
  let nextDropAt: Date | null = null;
  let nextRefundPercent: number | null = null;
  if (free) {
    nextDropAt = new Date(start.getTime() - FREE_CANCEL_HOURS * HOUR_MS);
    nextRefundPercent = 100 - feePercentFor(FREE_CANCEL_HOURS - 1);
  } else if (hoursLeft! > 0) {
    nextDropAt = new Date(start.getTime() - hoursLeft! * HOUR_MS);
    nextRefundPercent = 100 - feePercentFor(hoursLeft! - 1);
  }

  return {
    ok: true,
    price,
    feePercent,
    refundPercent: 100 - feePercent,
    fee: price - refund,
    refund,
    hoursLeft,
    nextDropAt,
    nextRefundPercent,
  };
}

/** Zwrot w % dla każdej godziny ostatniej doby: [24 h i więcej, 23 h, …, 0 h]. Do wykresu. */
export function refundCurve(): { hoursLeft: number; refundPercent: number }[] {
  return Array.from({ length: FREE_CANCEL_HOURS + 1 }, (_, i) => {
    const hoursLeft = FREE_CANCEL_HOURS - i;
    return { hoursLeft, refundPercent: 100 - feePercentFor(hoursLeft) };
  });
}
