// POST /api/orders {facilityId, userName, slots: [{date, from, to}, …]} → 201 {id, expiresAt}
// Z aplikacji mobilnej: nagłówek `Authorization: Bearer <token>` zamiast userName; zamówienie trafia na konto.
// Zamówienie z kilku terminów jednego obiektu: wspólna płatność i jeden licznik czasu.
// Sąsiednie godziny tego samego dnia łączymy w jedną rezerwację (jeden PIN, maks. 4 h).
// Najwyżej BOOKING_HORIZON_DAYS (30) dni do przodu, dalej → 400.
// Wszystko albo nic: przy kolizji choćby jednego terminu nie powstaje żadna rezerwacja (409).
import { connection } from "next/server";
import { currentAccount } from "@/lib/session";
import { writeTransaction } from "@/lib/db";
import { newOrderId } from "@/lib/order-view";
import { MAX_ORDER_SLOTS, hasInternalOverlap, hoursOf, mergeSlots } from "@/lib/orders";
import { expireOverdue, expirySeconds } from "@/lib/reservations";
import {
  BOOKING_HORIZON_DAYS,
  beyondHorizon,
  collidesWithReservations,
  collidesWithSchool,
  collidesWithSeries,
  hasStarted,
  parseDate,
  parseWeekdays,
  validateRange,
  type DatedRange,
} from "@/lib/slots";
import { ACTIVE_STATUSES, RES } from "@/lib/status";
import { pendingOrdersLimit, rememberOrder } from "@/lib/order-limits";
import { clientIp, ordersIpLimiter, tooManyAttempts } from "@/lib/rate-limit";
import { readJson } from "@/lib/body";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- pola sprawdzamy niżej, jedno po drugim
type Body = Record<string, any> | null;

const error = (message: string, status: number) => Response.json({ error: message }, { status });

const label = (r: DatedRange) =>
  `${parseDate(r.date).toLocaleDateString("pl-PL", { weekday: "short", day: "numeric", month: "numeric" })}, ${r.from}–${r.to}`;

export async function POST(request: Request) {
  await connection();
  // Najwyżej 10 prób złożenia zamówienia z jednego IP w 10 min.
  const ip = clientIp(request);
  const limit = ordersIpLimiter.take(`create:${ip}`);
  if (!limit.ok) return tooManyAttempts(limit.retryAfterSec);
  await expireOverdue();

  const read = await readJson(request);
  if ("error" in read) return read.error;
  const body = read.data as Body;
  if (!body || typeof body !== "object") return error("Nieprawidłowe dane", 400);
  const { facilityId, slots } = body as Record<string, unknown>;
  // Konto z aplikacji (Bearer) albo ze strony (ciasteczko Auth.js, plan B). Bez logowania: imię z formularza.
  const account = await currentAccount(request);
  if (request.headers.has("authorization") && !account) return error("Zaloguj się ponownie", 401);
  const userName = account ? account.email : typeof body.userName === "string" ? body.userName.trim() : "";
  if (typeof facilityId !== "string" || !facilityId) return error("Brak obiektu", 400);
  if (!userName) return error("Podaj imię", 400);
  // Najwyżej 2 nieopłacone zamówienia naraz z jednego IP i na jedno konto.
  const pending = await pendingOrdersLimit(ip, account?.id ?? null);
  if (pending) return pending;
  if (!Array.isArray(slots) || slots.length === 0) return error("Wybierz co najmniej jeden termin", 400);
  if (slots.length > MAX_ORDER_SLOTS) return error(`W jednym zamówieniu można wybrać najwyżej ${MAX_ORDER_SLOTS} godzin`, 400);

  for (const s of slots) {
    const invalid = validateRange(s ?? {});
    if (invalid) return error(invalid, 400);
  }
  // Te same terminy wysłane dwa razy liczymy raz; różne, ale nachodzące na siebie, odrzucamy.
  const ranges = [
    ...new Map((slots as DatedRange[]).map(({ date, from, to }) => [`${date} ${from} ${to}`, { date, from, to }])).values(),
  ];
  if (hasInternalOverlap(ranges)) return error("Terminy w zamówieniu nachodzą na siebie", 400);
  const blocks = mergeSlots(ranges);

  const now = new Date();
  const started = blocks.find((b) => hasStarted(b, now));
  if (started) return error(`Termin ${label(started)} już minął`, 400);
  const tooFar = blocks.find((b) => beyondHorizon(b, now));
  if (tooFar) return error(`${label(tooFar)}: rezerwować można najwyżej ${BOOKING_HORIZON_DAYS} dni do przodu`, 400);

  const orderId = newOrderId();
  const expiresAt = new Date(now.getTime() + expirySeconds() * 1000);

  // Kolizje i zapis w jednej transakcji: dwie osoby nie zajmą tego samego terminu.
  const result = await writeTransaction(async (tx) => {
    const facility = await tx.facility.findUnique({ where: { id: facilityId } });
    if (!facility) return error("Nie ma takiego obiektu", 404);

    const dates = [...new Set(blocks.map((b) => b.date))];
    const [schoolBlocks, reservations, series] = await Promise.all([
      tx.schoolBlock.findMany({ where: { facilityId } }),
      tx.reservation.findMany({ where: { facilityId, date: { in: dates }, status: { in: ACTIVE_STATUSES } } }),
      tx.series.findMany({ where: { facilityId } }),
    ]);
    const seriesRanges = series.map((s) => ({ ...s, weekdays: parseWeekdays(s.weekdays) }));

    for (const b of blocks) {
      if (collidesWithSchool(b, schoolBlocks)) return error(`${label(b)}: w tym czasie obiekt należy do szkoły`, 409);
      if (collidesWithReservations(b, reservations)) return error(`${label(b)}: ktoś właśnie zajął ten termin`, 409);
      if (collidesWithSeries(b, seriesRanges)) return error(`${label(b)}: w tym czasie trenuje klub`, 409);
    }

    for (const b of blocks) {
      await tx.reservation.create({
        data: {
          facilityId,
          userName,
          ...b,
          price: Math.round(facility.pricePerHour * hoursOf(b)),
          status: RES.OCZEKUJE,
          expiresAt,
          orderId,
          accountId: account?.id ?? null,
        },
      });
    }
    return orderId;
  });

  if (result instanceof Response) return result;
  rememberOrder(ip, result);
  return Response.json({ id: result, expiresAt: expiresAt.toISOString() }, { status: 201 });
}
