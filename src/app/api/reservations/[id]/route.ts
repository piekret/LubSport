import { connection } from "next/server";
import { expireOverdue, getReservationView, parseId } from "@/lib/reservations";

// GET /api/reservations/:id → {id, status, expiresAt, pin?, facility, date, from, to, price, userName}
// Strona płatności odpytuje go co 2 s.
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  await expireOverdue();

  const id = parseId((await ctx.params).id);
  const view = id && (await getReservationView(id));
  if (!view) return Response.json({ error: "Nie ma takiej rezerwacji" }, { status: 404 });
  return Response.json(view);
}
