// POST /api/operator/door-check: operator sprawdza kod przy drzwiach (np. mieszkaniec dzwoni z bramy).
// Właściciel: C (folder API operatora należy do D, dopisane za zgodą zespołu).
// Weryfikacja jak w kłódce (verifyPin z planem szkoły, kodami klubów i listą unieważnień), wynik trafia do dziennika zamka.
// Body: {lockId, pin, at?: "YYYY-MM-DDTHH:MM"} → {ok, …, lock, facility, checkedAt}
// `at` to czas demo: sprawdzenie „tak, jakby była ta godzina” (kod z biletu na jutro).
import { connection } from "next/server";
import { toDate, toHHMM } from "@/lib/codes";
import { db } from "@/lib/db";
import { checkDoor } from "@/lib/door";
import { RES } from "@/lib/status";

const error = (message: string, status: number) =>
  Response.json({ error: message }, { status });

export async function POST(request: Request) {
  await connection();
  const body = (await request.json().catch(() => null)) as {
    lockId?: unknown;
    pin?: unknown;
    at?: unknown;
  } | null;
  const lockId = body?.lockId;
  const pin =
    typeof body?.pin === "string" ? body.pin.replace(/\s/g, "") : null;
  if (typeof lockId !== "string" || !lockId) return error("Wybierz zamek", 400);
  if (!pin || !/^\d{6}$/.test(pin)) return error("Kod ma 6 cyfr", 400);

  let at = new Date();
  if (body?.at !== undefined) {
    if (
      typeof body.at !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(body.at)
    ) {
      return error("Nieprawidłowy czas, oczekiwano YYYY-MM-DDTHH:MM", 400);
    }
    at = new Date(body.at); // czas lokalny serwera, jak w kłódce
  }

  const lock = await db.lock.findUnique({
    where: { id: lockId },
    include: { facility: true },
  });
  if (!lock) return error("Nie ma takiego zamka", 404);
  const facilityId = lock.facilityId;

  const [blocks, series, cancelled, reservation] = await Promise.all([
    db.schoolBlock.findMany({ where: { facilityId } }),
    db.series.findMany({ where: { facilityId } }),
    db.reservation.findMany({
      where: { facilityId, status: RES.ANULOWANA, pin: { not: null } },
      select: { pin: true },
    }),
    db.reservation.findFirst({
      where: { facilityId, pin },
      orderBy: { id: "desc" },
      select: {
        userName: true,
        date: true,
        from: true,
        to: true,
        status: true,
      },
    }),
  ]);

  const result = checkDoor({
    config: {
      secret: lock.facility.secret,
      facilityId,
      schoolBlocks: blocks.map((b) => ({
        weekday: b.weekday,
        date: b.date,
        from: b.from,
        to: b.to,
      })),
      series: series.map((s) => ({
        pin: s.pin,
        weekdays: s.weekdays.split(",").map(Number),
        from: s.from,
        to: s.to,
        validFrom: s.validFrom,
        validTo: s.validTo,
      })),
      revoked: cancelled.map((r) => r.pin!),
    },
    pin,
    at,
    reservation,
  });

  // Do dziennika zamka, jak próba na klawiaturze. Czas zapisu: prawdziwy; czas demo w opisie.
  const demo = body?.at
    ? ` (czas demo ${toDate(at)} ${toHHMM(at.getHours() * 60 + at.getMinutes())})`
    : "";
  await db.event.create({
    data: {
      lockId,
      type: result.ok ? "OTWARCIE" : "ODMOWA",
      detail:
        (result.ok
          ? `Panel operatora: otwarto, okno ${result.window}`
          : `Panel operatora: ${result.reason}`) + demo,
      at: new Date(),
    },
  });

  return Response.json(
    {
      ...result,
      lock: { id: lock.id, name: lock.name },
      facility: { id: facilityId, name: lock.facility.name },
      checkedAt: `${toDate(at)}T${toHHMM(at.getHours() * 60 + at.getMinutes())}`,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
