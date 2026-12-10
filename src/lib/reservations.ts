// Logika rezerwacji na bazie. Właściciel: A.
import { db } from "@/lib/db";
import { RES } from "@/lib/status";

/**
 * Wygasanie "leniwe": nieopłacone rezerwacje po terminie → WYGASLA.
 * Wołać na początku KAŻDEGO endpointu rezerwacji i slotów (bez crona i workerów).
 */
export async function expireOverdue(now: Date = new Date()): Promise<number> {
  const { count } = await db.reservation.updateMany({
    where: { status: RES.OCZEKUJE, expiresAt: { lt: now } },
    data: { status: RES.WYGASLA },
  });
  return count;
}
