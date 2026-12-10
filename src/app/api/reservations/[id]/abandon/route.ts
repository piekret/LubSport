import { connection } from "next/server";
import { db } from "@/lib/db";
import { expireOverdue, getReservationView, parseId } from "@/lib/reservations";
import { RES } from "@/lib/status";

// POST /api/reservations/:id/abandon ("Porzuć") → rezerwacja WYGASLA, slot wraca do puli.
// Tylko z OCZEKUJE: opłaconej rezerwacji nie da się porzucić tym przyciskiem.
export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  await expireOverdue();

  const id = parseId((await ctx.params).id);
  const r = id ? await db.reservation.findUnique({ where: { id } }) : null;
  if (!r) return Response.json({ error: "Nie ma takiej rezerwacji" }, { status: 404 });

  if (r.status === RES.OCZEKUJE) {
    await db.reservation.updateMany({
      where: { id: r.id, status: RES.OCZEKUJE },
      data: { status: RES.WYGASLA },
    });
  } else if (r.status !== RES.WYGASLA) {
    return Response.json({ error: "Tej rezerwacji nie można porzucić", status: r.status }, { status: 409 });
  }
  // Już WYGASLA → zwracamy ją bez błędu (porzucenie jest idempotentne).
  return Response.json(await getReservationView(r.id));
}
