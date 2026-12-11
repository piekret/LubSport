// POST /api/orders/:id/pay (płatność udawana) → wszystkie terminy zamówienia OPLACONA, każdy z własnym PIN-em.
// Wszystko albo nic: jeśli któryś termin wygasł albo nie czeka na płatność, nic nie zostaje opłacone.
import { after, connection } from "next/server";
import { generatePin } from "@/lib/codes";
import { writeTransaction } from "@/lib/db";
import { notifyPaidOrder } from "@/lib/notify";
import { getOrderView, parseOrderId } from "@/lib/order-view";
import { expireOverdue } from "@/lib/reservations";
import { clientIp, ordersIpLimiter, tooManyAttempts } from "@/lib/rate-limit";
import { RES } from "@/lib/status";

class Conflict extends Error {}

export async function POST(request: Request, ctx: RouteContext<"/api/orders/[id]/pay">) {
  await connection();
  // Najwyżej 10 żądań z jednego IP w 10 min (osobny licznik od składania zamówień).
  const limit = ordersIpLimiter.take(`pay:${clientIp(request)}`);
  if (!limit.ok) return tooManyAttempts(limit.retryAfterSec);
  await expireOverdue();

  const id = parseOrderId((await ctx.params).id);
  if (!id) return Response.json({ error: "Nie ma takiego zamówienia" }, { status: 404 });

  try {
    const found = await writeTransaction(async (tx) => {
      const items = await tx.reservation.findMany({ where: { orderId: id }, include: { facility: true } });
      if (items.length === 0) return false;

      const now = new Date();
      if (items.every((r) => r.status === RES.OPLACONA || r.status === RES.ZAKONCZONA)) {
        throw new Conflict("Zamówienie jest już opłacone");
      }
      if (items.some((r) => r.status !== RES.OCZEKUJE || r.expiresAt <= now)) {
        throw new Conflict("Zamówienie wygasło, terminy wróciły do puli");
      }

      for (const r of items) {
        const pin = generatePin(r.facility.secret, r.facilityId, r.date, r.from, r.to, "jednorazowy");
        const { count } = await tx.reservation.updateMany({
          where: { id: r.id, status: RES.OCZEKUJE, expiresAt: { gt: now } },
          data: { status: RES.OPLACONA, pin },
        });
        if (count === 0) throw new Conflict("Tego zamówienia nie można opłacić");
      }
      return true;
    });
    if (!found) return Response.json({ error: "Nie ma takiego zamówienia" }, { status: 404 });
  } catch (e) {
    if (e instanceof Conflict) return Response.json({ error: e.message }, { status: 409 });
    throw e;
  }

  // Mail z PIN-ami po odpowiedzi: błąd albo wolny Resend nie psuje płatności (notify łapie i loguje).
  after(() => notifyPaidOrder(id));
  return Response.json(await getOrderView(id));
}
