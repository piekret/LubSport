// POST /api/me/reservations/:id/cancel (Authorization: Bearer)
// Mieszkaniec odwołuje swoją opłaconą rezerwację. Zwrot liczy src/lib/refund.ts (100% do 24 h przed, potem coraz mniej).
// Status → ANULOWANA, więc PIN trafia na listę `revoked` i kłódka odrzuci go po najbliższej synchronizacji.
import { connection } from "next/server";
import { accountFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { quoteRefund, startOf } from "@/lib/refund";
import { expireOverdue, parseId } from "@/lib/reservations";
import { RES } from "@/lib/status";

export async function POST(request: Request, ctx: RouteContext<"/api/me/reservations/[id]/cancel">) {
  await connection();
  const account = await accountFromRequest(request);
  if (!account) return Response.json({ error: "Zaloguj się ponownie" }, { status: 401 });

  const id = parseId((await ctx.params).id);
  if (id === null) return Response.json({ error: "Nieprawidłowy numer rezerwacji" }, { status: 400 });
  await expireOverdue();

  const r = await db.reservation.findUnique({ where: { id } });
  if (!r || r.accountId !== account.id) return Response.json({ error: "Nie ma takiej rezerwacji" }, { status: 404 });
  if (r.status !== RES.OPLACONA) {
    const error =
      r.status === RES.OCZEKUJE ? "Ta rezerwacja nie jest opłacona. Zrezygnuj z niej na ekranie płatności." : "Tej rezerwacji nie można już odwołać";
    return Response.json({ error }, { status: 409 });
  }

  const now = new Date();
  const quote = quoteRefund(r.price, startOf(r.date, r.from), now);
  if (!quote.ok) return Response.json({ error: quote.message }, { status: 409 });

  // updateMany z warunkiem na status: dwa szybkie kliknięcia nie odwołają (i nie zwrócą) dwa razy.
  const done = await db.reservation.updateMany({
    where: { id, status: RES.OPLACONA },
    data: { status: RES.ANULOWANA, refund: quote.refund, cancelledAt: now },
  });
  if (done.count === 0) return Response.json({ error: "Tej rezerwacji nie można już odwołać" }, { status: 409 });

  return Response.json({
    id,
    status: RES.ANULOWANA,
    price: r.price,
    refund: quote.refund,
    fee: quote.fee,
    feePercent: quote.feePercent,
  });
}
