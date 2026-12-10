// GET /api/me (Authorization: Bearer) → {account, reservations: [...]}
// Rezerwacje konta od najnowszych; PIN tylko dla opłaconych i zakończonych (jak na bilecie).
import { connection } from "next/server";
import { accountFromRequest, publicAccount } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasTicket } from "@/lib/orders";
import { expireOverdue } from "@/lib/reservations";

export async function GET(request: Request) {
  await connection();
  const account = await accountFromRequest(request);
  if (!account) return Response.json({ error: "Zaloguj się ponownie" }, { status: 401 });
  await expireOverdue();

  const reservations = await db.reservation.findMany({
    where: { accountId: account.id },
    orderBy: [{ date: "desc" }, { from: "desc" }],
    take: 50,
    include: { facility: { select: { id: true, name: true, type: true, district: true } } },
  });
  return Response.json({
    account: publicAccount(account),
    reservations: reservations.map((r) => ({
      id: r.id,
      orderId: r.orderId,
      facility: r.facility,
      date: r.date,
      from: r.from,
      to: r.to,
      price: r.price,
      status: r.status,
      expiresAt: r.expiresAt.toISOString(),
      pin: hasTicket(r.status) ? r.pin : null,
      refund: r.refund,
      cancelledAt: r.cancelledAt?.toISOString() ?? null,
    })),
  });
}
