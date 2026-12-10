// GET /api/school-blocks/preview?facilityId=&date=&from=&to= (dyrektor) → {reservations: [...]}
// Podgląd przed zapisaniem blokady: które rezerwacje zostałyby odwołane. Ta sama funkcja co w POST /api/school-blocks
// (reservationsHitByBlock: aktywne rezerwacje OCZEKUJE/OPLACONA nachodzące na blokadę). Niczego nie zmienia.
import { connection, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { expireOverdue } from "@/lib/reservations";
import { reservationsHitByBlock } from "@/lib/school-blocks";
import { requireStaff } from "@/lib/session";
import { isValidDate, isValidTime } from "@/lib/slots";
import { ACTIVE_STATUSES } from "@/lib/status";

const error = (message: string, status: number) => Response.json({ error: message }, { status });

export async function GET(request: NextRequest) {
  await connection();
  const who = await requireStaff(request, ["DYREKTOR"]);
  if (who instanceof Response) return who;

  const q = request.nextUrl.searchParams;
  const facilityId = q.get("facilityId");
  const date = q.get("date");
  const from = q.get("from");
  const to = q.get("to");
  if (!facilityId) return error("Brak obiektu", 400);
  if (!isValidDate(date)) return error("Nieprawidłowa data, oczekiwano YYYY-MM-DD", 400);
  if (!isValidTime(from) || !isValidTime(to) || from >= to) return error("Nieprawidłowe godziny", 400);

  await expireOverdue();
  const active = await db.reservation.findMany({
    where: { facilityId, date, status: { in: ACTIVE_STATUSES } },
    orderBy: { from: "asc" },
  });
  const hit = reservationsHitByBlock({ weekday: null, date, from, to }, active);
  return Response.json({
    // Bez PIN-ów: dyrektor ich nie potrzebuje.
    reservations: hit.map((r) => ({ id: r.id, userName: r.userName, from: r.from, to: r.to, price: r.price, status: r.status })),
  });
}
