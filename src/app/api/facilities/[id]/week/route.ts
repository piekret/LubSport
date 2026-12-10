import { connection, type NextRequest } from "next/server";
import { toDate } from "@/lib/codes";
import { db } from "@/lib/db";
import { expireOverdue } from "@/lib/reservations";
import { addDays, buildWeek, isValidDate, parseWeekdays, WEEK_DAYS } from "@/lib/slots";
import { ACTIVE_STATUSES } from "@/lib/status";

// GET /api/facilities/:id/week?start=YYYY-MM-DD → Slot[] ({date, from, to, state}).
// Bez `start` zwraca tydzień od dzisiaj.
export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  await expireOverdue();

  const { id } = await ctx.params;
  const start = request.nextUrl.searchParams.get("start") ?? toDate(new Date());
  if (!isValidDate(start)) {
    return Response.json({ error: "Nieprawidłowa data, oczekiwano YYYY-MM-DD" }, { status: 400 });
  }

  const facility = await db.facility.findUnique({ where: { id }, select: { id: true } });
  if (!facility) return Response.json({ error: "Nie ma takiego obiektu" }, { status: 404 });

  const end = addDays(start, WEEK_DAYS - 1);
  const [blocks, reservations, series] = await Promise.all([
    db.schoolBlock.findMany({
      where: { facilityId: id },
      select: { weekday: true, date: true, from: true, to: true },
    }),
    db.reservation.findMany({
      where: { facilityId: id, status: { in: ACTIVE_STATUSES }, date: { gte: start, lte: end } },
      select: { date: true, from: true, to: true },
    }),
    db.series.findMany({
      where: { facilityId: id, validFrom: { lte: end }, validTo: { gte: start } },
      select: { weekdays: true, from: true, to: true, validFrom: true, validTo: true },
    }),
  ]);

  const seriesRanges = series.map((s) => ({ ...s, weekdays: parseWeekdays(s.weekdays) }));
  return Response.json(buildWeek(start, blocks, reservations, seriesRanges));
}
