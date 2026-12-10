import { connection } from "next/server";
import { toDate, toHHMM, toMin } from "@/lib/codes";
import { db } from "@/lib/db";
import { expireOverdue, expirySeconds } from "@/lib/reservations";
import {
  collidesWithReservations,
  collidesWithSchool,
  collidesWithSeries,
  parseWeekdays,
  validateRange,
} from "@/lib/slots";
import { ACTIVE_STATUSES, RES } from "@/lib/status";

const error = (message: string, status: number) => Response.json({ error: message }, { status });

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
  const nowHHMM = toHHMM(now.getHours() * 60 + now.getMinutes());
  if (range.date < toDate(now) || (range.date === toDate(now) && range.from < nowHHMM)) {
    return error("Nie można rezerwować terminu, który już minął", 400);
  }

  // Sprawdzenie kolizji i zapis w jednej transakcji, żeby dwie osoby nie zajęły tego samego slotu.
  const result = await db.$transaction(async (tx) => {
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
