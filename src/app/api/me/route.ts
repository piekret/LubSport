// GET /api/me (Authorization: Bearer z aplikacji albo ciasteczko sesji strony) → {account, reservations: [...]}
// Rezerwacje konta od najnowszych; PIN tylko dla opłaconych i zakończonych (jak na bilecie).
import { connection } from "next/server";
import { publicAccount } from "@/lib/auth";
import { currentAccount } from "@/lib/session";
import { db } from "@/lib/db";
import { hasTicket } from "@/lib/orders";
import { expireOverdue } from "@/lib/reservations";

export async function GET(request: Request) {
  await connection();
  const account = await currentAccount(request);
  if (!account) return Response.json({ error: "Zaloguj się ponownie" }, { status: 401 });
  await expireOverdue();

  const reservations = await db.reservation.findMany({
    where: { accountId: account.id },
    orderBy: [{ date: "desc" }, { from: "desc" }],
    take: 50,
    // locks: nazwy zamków na bilecie (strona /moje); aplikacja mobilna może je pominąć.
    include: {
      facility: {
        select: { id: true, name: true, type: true, district: true, locks: { select: { id: true, name: true }, orderBy: { id: "asc" } } },
      },
    },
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
      cancelledBy: r.cancelledBy,
    })),
  });
}
