import { connection } from "next/server";
import { generatePin } from "@/lib/codes";
import { db } from "@/lib/db";
import { expireOverdue, getReservationView, parseId } from "@/lib/reservations";
import { RES } from "@/lib/status";

// POST /api/reservations/:id/pay (płatność udawana) → rezerwacja OPLACONA z PIN-em.
// To JEDYNE miejsce, w którym powstaje PIN rezerwacji: tylko z OCZEKUJE i przed expiresAt.
export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  await expireOverdue();

  const id = parseId((await ctx.params).id);
  const r = id ? await db.reservation.findUnique({ where: { id }, include: { facility: true } }) : null;
  if (!r) return Response.json({ error: "Nie ma takiej rezerwacji" }, { status: 404 });

  const now = new Date();
  if (r.status !== RES.OCZEKUJE || r.expiresAt <= now) {
    const message =
      r.status === RES.WYGASLA || r.expiresAt <= now
        ? "Rezerwacja wygasła, slot wrócił do puli"
        : r.status === RES.OPLACONA
          ? "Rezerwacja jest już opłacona"
          : "Tej rezerwacji nie można opłacić";
    return Response.json({ error: message, status: r.status }, { status: 409 });
  }

  const pin = generatePin(r.facility.secret, r.facilityId, r.date, r.from, r.to, "jednorazowy");
  // Warunek w where: nie opłacimy dwa razy ani po wygaśnięciu, nawet przy równoległych kliknięciach.
  const { count } = await db.reservation.updateMany({
    where: { id: r.id, status: RES.OCZEKUJE, expiresAt: { gt: now } },
    data: { status: RES.OPLACONA, pin },
  });
  if (count === 0) return Response.json({ error: "Tej rezerwacji nie można opłacić" }, { status: 409 });

  return Response.json(await getReservationView(r.id));
}
