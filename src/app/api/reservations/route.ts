import { connection } from "next/server";
import { toMin } from "@/lib/codes";
import { db, writeTransaction } from "@/lib/db";
import { toMyReservation } from "@/lib/my-reservations";
import { expireOverdue, expirySeconds } from "@/lib/reservations";
import {
  collidesWithReservations,
  collidesWithSchool,
  collidesWithSeries,
  hasStarted,
  parseWeekdays,
  validateRange,
} from "@/lib/slots";
import { ACTIVE_STATUSES, RES } from "@/lib/status";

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

// POST /api/reservations {facilityId, date, from, to, userName} → 201 {id, status, expiresAt} | 409 przy kolizji.
// Serwer nie ufa frontendowi: kolizje ze szkołą, rezerwacjami i klubami sprawdzamy tu ponownie.
export async function POST(request: Request) {
  await connection();
  await expireOverdue();

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return error("Nieprawidłowe dane", 400);
  const { facilityId, date, from, to } = body as Record<string, unknown>;
  const userName = typeof body.userName === "string" ? body.userName.trim() : "";
  if (typeof facilityId !== "string" || !facilityId) return error("Brak obiektu", 400);
  if (!userName) return error("Podaj imię", 400);
  const invalid = validateRange({ date, from, to });
  if (invalid) return error(invalid, 400);
  const range = { date: date as string, from: from as string, to: to as string };

  const now = new Date();
  if (hasStarted(range, now)) return error("Nie można rezerwować terminu, który już minął", 400);

  // Sprawdzenie kolizji i zapis w jednej transakcji, żeby dwie osoby nie zajęły tego samego slotu.
  const result = await writeTransaction(async (tx) => {
    const facility = await tx.facility.findUnique({ where: { id: facilityId } });
    if (!facility) return error("Nie ma takiego obiektu", 404);

    const [blocks, reservations, series] = await Promise.all([
      tx.schoolBlock.findMany({ where: { facilityId } }),
      tx.reservation.findMany({ where: { facilityId, date: range.date, status: { in: ACTIVE_STATUSES } } }),
      tx.series.findMany({ where: { facilityId } }),
    ]);
    if (collidesWithSchool(range, blocks)) return error("W tym czasie obiekt należy do szkoły", 409);
    if (collidesWithReservations(range, reservations)) return error("Ktoś właśnie zajął ten termin", 409);
    const seriesRanges = series.map((s) => ({ ...s, weekdays: parseWeekdays(s.weekdays) }));
    if (collidesWithSeries(range, seriesRanges)) return error("W tym czasie trenuje klub", 409);

    const hours = (toMin(range.to) - toMin(range.from)) / 60;
    return tx.reservation.create({
      data: {
        facilityId,
        userName,
        ...range,
        price: Math.round(facility.pricePerHour * hours),
        status: RES.OCZEKUJE,
        expiresAt: new Date(now.getTime() + expirySeconds() * 1000),
      },
    });
  });

  if (result instanceof Response) return result;
  return Response.json(
    { id: result.id, status: result.status, expiresAt: result.expiresAt.toISOString() },
    { status: 201 },
  );
}
