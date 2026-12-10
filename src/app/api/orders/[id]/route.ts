// GET /api/orders/:id → {id, status, expiresAt, userName, total, facility, items: [{id, date, from, to, price, status, pin?}]}
// Strona /zamowienie/:id odpytuje go co 2 s, dopóki zamówienie czeka na płatność.
import { connection } from "next/server";
import { getOrderView, parseOrderId } from "@/lib/order-view";
import { expireOverdue } from "@/lib/reservations";

export async function GET(_request: Request, ctx: RouteContext<"/api/orders/[id]">) {
  await connection();
  await expireOverdue();

  const id = parseOrderId((await ctx.params).id);
  const view = id && (await getOrderView(id));
  if (!view) return Response.json({ error: "Nie ma takiego zamówienia" }, { status: 404 });
  return Response.json(view);
}
