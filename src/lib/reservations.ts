// Logika rezerwacji na bazie. Właściciel: A.
import { db } from "@/lib/db";
import { clockOf } from "@/lib/slots";
import { RES } from "@/lib/status";

/** Czas na opłacenie (sekundy) z .env: 60 na demo, 900 normalnie. */
export function expirySeconds(): number {
  const s = Number(process.env.EXPIRY_SECONDS);
  return Number.isFinite(s) && s > 0 ? s : 900;
}

/**
 * Porządki "leniwe", bez crona i workerów. Wołać na początku KAŻDEGO endpointu rezerwacji i slotów:
 * - nieopłacone po terminie → WYGASLA (slot wraca do puli, PIN nigdy nie powstał),
 * - opłacone, których godzina końca minęła → ZAKONCZONA.
 */
export async function expireOverdue(now: Date = new Date()): Promise<void> {
  const { date: today, time } = clockOf(now);
  const overdue = { status: RES.OCZEKUJE, expiresAt: { lt: now } };
  const finished = { status: RES.OPLACONA, OR: [{ date: { lt: today } }, { date: today, to: { lte: time } }] };

  // Najpierw tani odczyt: zapis w SQLite blokuje całą bazę, a ta funkcja leci przy każdym odpytaniu
  // (płatność co 2 s, kłódka i operator co 3 s). Piszemy tylko wtedy, gdy naprawdę jest co zmienić.
  const [hasOverdue, hasFinished] = await Promise.all([
    db.reservation.findFirst({ where: overdue, select: { id: true } }),
    db.reservation.findFirst({ where: finished, select: { id: true } }),
  ]);
  if (hasOverdue) await db.reservation.updateMany({ where: overdue, data: { status: RES.WYGASLA } });
  if (hasFinished) await db.reservation.updateMany({ where: finished, data: { status: RES.ZAKONCZONA } });
}

/** Id rezerwacji z adresu: liczba całkowita > 0 albo null. */
export function parseId(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * Rezerwacja w kształcie z kontraktu: {id, status, expiresAt, pin?, facility, date, from, to}.
 * PIN tylko dla opłaconych / zakończonych (anulowany trafia na listę revoked, nie do mieszkańca).
 * Bez `secret` obiektu.
 */
export async function getReservationView(id: number) {
  const r = await db.reservation.findUnique({
    where: { id },
    include: {
      facility: {
        select: { id: true, name: true, school: true, locks: { select: { id: true, name: true }, orderBy: { id: "asc" } } },
      },
    },
  });
  if (!r) return null;
  const showPin = r.status === RES.OPLACONA || r.status === RES.ZAKONCZONA;
  return {
    id: r.id,
    status: r.status,
    expiresAt: r.expiresAt.toISOString(),
    pin: showPin ? r.pin : null,
    facility: r.facility,
    date: r.date,
    from: r.from,
    to: r.to,
    price: r.price,
    userName: r.userName,
  };
}
