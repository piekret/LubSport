// Rezerwacje mieszkańca. Nowe rezerwacje powstają przez zamówienia (/api/orders). Właściciel: A.
import { connection } from "next/server";
import { db } from "@/lib/db";
import { toMyReservation } from "@/lib/my-reservations";
import { expireOverdue } from "@/lib/reservations";

const error = (message: string, status: number) => Response.json({ error: message }, { status });

// GET /api/reservations?user=Anna → [{id, orderId, status, date, from, to, price, pin, facility:{id,name,locks}}]
// „Moje rezerwacje” (/moje). PIN tylko przy OPLACONA. Bez `user` nie zwracamy nic, żeby nie wypisać cudzych rezerwacji.
export async function GET(request: Request) {
  await connection();
  await expireOverdue();

  const user = new URL(request.url).searchParams.get("user")?.trim();
  if (!user) return error("Podaj imię", 400);

  const rows = await db.reservation.findMany({
    where: { userName: user },
    orderBy: [{ date: "asc" }, { from: "asc" }],
    include: {
      facility: {
        select: { id: true, name: true, locks: { select: { id: true, name: true }, orderBy: { id: "asc" } } },
      },
    },
  });
  return Response.json(rows.map(toMyReservation));
}
