// Blokady szkoły: dyrektor zmienia plan (S3). Właściciel: A.
import { after, connection, type NextRequest } from "next/server";
import { db, writeTransaction } from "@/lib/db";
import { notifyCancelledBySchool } from "@/lib/notify";
import { expireOverdue } from "@/lib/reservations";
import { cancellationRecipients, reservationsHitByBlock } from "@/lib/school-blocks";
import { isValidDate, isValidTime } from "@/lib/slots";
import { ACTIVE_STATUSES, CANCELLED_BY, RES } from "@/lib/status";
import { requireStaff } from "@/lib/session";
import { readJson } from "@/lib/body";

const error = (message: string, status: number) => Response.json({ error: message }, { status });

const blockView = (b: {
  id: number;
  facilityId: string;
  weekday: number | null;
  date: string | null;
  from: string;
  to: string;
  reason: string;
}) => ({ id: b.id, facilityId: b.facilityId, weekday: b.weekday, date: b.date, from: b.from, to: b.to, reason: b.reason });

// GET /api/school-blocks?facilityId=sala-1 → blokady obiektu (cotygodniowe i jednorazowe), dla panelu dyrektora.
export async function GET(request: NextRequest) {
  await connection();
  // Trener też czyta wydarzenia szkoły (jego ekran pokazuje, kiedy sala jest zajęta).
  const who = await requireStaff(request, ["DYREKTOR", "OPERATOR", "TRENER"]);
  if (who instanceof Response) return who;
  const facilityId = request.nextUrl.searchParams.get("facilityId");
  const blocks = await db.schoolBlock.findMany({
    where: facilityId ? { facilityId } : {},
    orderBy: [{ facilityId: "asc" }, { date: "asc" }, { weekday: "asc" }, { from: "asc" }],
  });
  return Response.json(blocks.map(blockView));
}

// POST /api/school-blocks {facilityId, date, from, to, reason} → 201 {block, cancelled: Reservation[]}
// Szkoła ma pierwszeństwo: kolidujące rezerwacje OCZEKUJE/OPLACONA → ANULOWANA.
// PIN-y anulowanych trafiają do kłódki na listę `revoked` przy najbliższym sync (endpoint C).
export async function POST(request: Request) {
  await connection();
  const who = await requireStaff(request, ["DYREKTOR"]);
  if (who instanceof Response) return who;
  await expireOverdue();

  const read = await readJson(request);
  if ("error" in read) return read.error;
  const body = read.data as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return error("Nieprawidłowe dane", 400);
  const { facilityId, date, from, to } = body;
  const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim() : "Blokada szkoły";
  if (typeof facilityId !== "string" || !facilityId) return error("Brak obiektu", 400);
  if (!isValidDate(date)) return error("Nieprawidłowa data, oczekiwano YYYY-MM-DD", 400);
  if (!isValidTime(from) || !isValidTime(to)) return error("Nieprawidłowa godzina, oczekiwano HH:MM", 400);
  if (from >= to) return error("Godzina końca musi być późniejsza niż początku", 400);

  const result = await writeTransaction(async (tx) => {
    const facility = await tx.facility.findUnique({ where: { id: facilityId }, select: { id: true, name: true } });
    if (!facility) return error("Nie ma takiego obiektu", 404);

    const block = await tx.schoolBlock.create({ data: { facilityId, date, from, to, reason } });
    await tx.facility.update({ where: { id: facilityId }, data: { planChangedAt: new Date() } });

    const active = await tx.reservation.findMany({
      where: { facilityId, date, status: { in: ACTIVE_STATUSES } },
      orderBy: { from: "asc" },
    });
    const hit = reservationsHitByBlock(block, active);
    // Odwołuje szkoła, więc opłacone wracają w całości; nieopłacone niczego nie kosztowały (refund zostaje pusty).
    const cancelledAt = new Date();
    for (const r of hit) {
      await tx.reservation.update({
        where: { id: r.id },
        data: {
          status: RES.ANULOWANA,
          cancelledAt,
          cancelledBy: CANCELLED_BY.SZKOLA,
          refund: r.status === RES.OPLACONA ? r.price : null,
        },
      });
    }
    return { block, cancelled: hit, facilityName: facility.name };
  });

  if (result instanceof Response) return result;
  // Mieszkańcy z kontem dostają mail po odpowiedzi; błąd maila nie cofa blokady (notify łapie i loguje).
  const recipients = cancellationRecipients(result.cancelled);
  after(() => notifyCancelledBySchool({ facilityName: result.facilityName, reason, recipients }));
  return Response.json(
    {
      block: blockView(result.block),
      // Bez PIN-u: dyrektor go nie potrzebuje, a kłódka dostaje go w `revoked`.
      cancelled: result.cancelled.map((r) => ({
        id: r.id,
        facilityId: r.facilityId,
        userName: r.userName,
        date: r.date,
        from: r.from,
        to: r.to,
        price: r.price,
        refund: r.status === RES.OPLACONA ? r.price : null,
        previousStatus: r.status,
        status: RES.ANULOWANA,
      })),
    },
    { status: 201 },
  );
}
