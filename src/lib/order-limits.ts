// Ile nieopłaconych zamówień naraz może trzymać jedna osoba. Tylko serwer.
// Zamówienie blokuje terminy na czas płatności (15 min), więc bez limitu jeden skrypt zająłby cały tydzień
// wszystkich obiektów i nikt inny nie mógłby zarezerwować.
import { db } from "./db";
import { RES } from "./status";

export const MAX_PENDING_ORDERS = 2;

// IP → id zamówień złożonych z tego adresu (w pamięci procesu; stan zamówień i tak czytamy z bazy).
const g = globalThis as unknown as { ordersByIp?: Map<string, Set<string>> };
const ordersByIp = (g.ordersByIp ??= new Map());

/** Zapamiętuje zamówienie złożone z danego IP. */
export function rememberOrder(ip: string, orderId: string) {
  const set = ordersByIp.get(ip) ?? new Set<string>();
  set.add(orderId);
  ordersByIp.set(ip, set);
}

/** Tylko dla testów. */
export function forgetOrders() {
  ordersByIp.clear();
}

/**
 * 429, gdy z tego IP albo na to konto czekają już na płatność 2 zamówienia; inaczej null.
 * Wołać po expireOverdue(), żeby przeterminowane zamówienia nie liczyły się jako czekające.
 */
export async function pendingOrdersLimit(ip: string, accountId: number | null, now = new Date()): Promise<Response | null> {
  const known = [...(ordersByIp.get(ip) ?? [])];
  const or = [
    ...(known.length ? [{ orderId: { in: known } }] : []),
    ...(accountId !== null ? [{ accountId }] : []),
  ];
  if (or.length === 0) return null;
  const pending = await db.reservation.findMany({
    where: { status: RES.OCZEKUJE, expiresAt: { gt: now }, OR: or },
    select: { orderId: true, expiresAt: true, accountId: true },
  });

  // Sprzątanie: zapamiętujemy tylko zamówienia, które jeszcze czekają.
  const stillPending = new Set(pending.map((r) => r.orderId).filter((id): id is string => !!id && known.includes(id)));
  if (stillPending.size) ordersByIp.set(ip, stillPending);
  else ordersByIp.delete(ip);

  const byIp = new Set(pending.filter((r) => r.orderId && known.includes(r.orderId)).map((r) => r.orderId));
  const byAccount = new Set(pending.filter((r) => accountId !== null && r.accountId === accountId).map((r) => r.orderId));
  if (byIp.size < MAX_PENDING_ORDERS && byAccount.size < MAX_PENDING_ORDERS) return null;

  // Retry-After: do wygaśnięcia najstarszego czekającego zamówienia.
  const soonest = Math.min(...pending.map((r) => r.expiresAt.getTime()));
  const retryAfterSec = Math.max(1, Math.ceil((soonest - now.getTime()) / 1000));
  return Response.json(
    { error: `Masz już ${MAX_PENDING_ORDERS} nieopłacone zamówienia. Zapłać albo porzuć jedno z nich.` },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
  );
}
