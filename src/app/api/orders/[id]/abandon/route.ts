// POST /api/orders/:id/abandon ("Porzuć") → nieopłacone terminy zamówienia WYGASLA, wracają do puli.
// Idempotentne: porzucone lub wygasłe zamówienie zwracamy bez błędu; opłaconego nie da się porzucić.
import { connection } from "next/server";
import { db } from "@/lib/db";
import { getOrderView, parseOrderId } from "@/lib/order-view";
import { expireOverdue } from "@/lib/reservations";
import { clientIp, ordersIpLimiter, tooManyAttempts } from "@/lib/rate-limit";
import { RES } from "@/lib/status";

export async function POST(request: Request, ctx: RouteContext<"/api/orders/[id]/abandon">) {
  await connection();
  // Najwyżej 10 żądań z jednego IP w 10 min (osobny licznik od składania zamówień).
  const limit = ordersIpLimiter.take(`abandon:${clientIp(request)}`);
  if (!limit.ok) return tooManyAttempts(limit.retryAfterSec);
  await expireOverdue();

  const id = parseOrderId((await ctx.params).id);
  const view = id && (await getOrderView(id));
  if (!id || !view) return Response.json({ error: "Nie ma takiego zamówienia" }, { status: 404 });
  if (view.status === RES.OPLACONA) {
    return Response.json({ error: "Opłaconego zamówienia nie można porzucić", status: view.status }, { status: 409 });
  }

  await db.reservation.updateMany({ where: { orderId: id, status: RES.OCZEKUJE }, data: { status: RES.WYGASLA } });
  return Response.json(await getOrderView(id));
}
