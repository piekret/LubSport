// Serie klubowe: stały kod cykliczny trenera na semestr (S4). Właściciel: A.
import { randomInt } from "node:crypto";
import { connection, type NextRequest } from "next/server";
import { db, writeTransaction } from "@/lib/db";
import { parseSeriesInput, seriesCollidesWithSchool, seriesOverlap, uniquePin } from "@/lib/series";
import { parseWeekdays } from "@/lib/slots";
import { requireStaff } from "@/lib/session";
import { readJson } from "@/lib/body";

type SeriesRow = Awaited<ReturnType<typeof db.series.findFirstOrThrow>> & { facility: { name: string } };

// Kształt odpowiedzi: dni jako [2, 4], nazwa obiektu do wyświetlenia. Bez `secret`.
const view = (s: SeriesRow) => ({
  id: s.id,
  facilityId: s.facilityId,
  facilityName: s.facility.name,
  clubName: s.clubName,
  weekdays: parseWeekdays(s.weekdays),
  from: s.from,
  to: s.to,
  validFrom: s.validFrom,
  validTo: s.validTo,
  pin: s.pin,
});

// GET /api/series?club=KS%20Siatkarz[&facilityId=sala-1] → lista serii (ekran trenera). Bez filtrów: wszystkie.
export async function GET(request: NextRequest) {
  await connection();
  // Serie zawierają PIN-y klubów: trener widzi tylko swój klub, operator i dyrektor wszystkie.
  const who = await requireStaff(request, ["TRENER", "OPERATOR", "DYREKTOR"]);
  if (who instanceof Response) return who;
  const isCoach = who.role === "TRENER";
  // Trener bez przypisanego klubu nie widzi nic (pusty filtr znaczyłby „wszystkie kluby”).
  if (isCoach && !who.clubName) return Response.json([]);
  const club = isCoach ? who.clubName : request.nextUrl.searchParams.get("club");
  const facilityId = request.nextUrl.searchParams.get("facilityId");
  const series = await db.series.findMany({
    where: { ...(club ? { clubName: club } : {}), ...(facilityId ? { facilityId } : {}) },
    include: { facility: { select: { name: true } } },
    orderBy: [{ facilityId: "asc" }, { id: "asc" }],
  });
  return Response.json(series.map(view));
}

// POST /api/series {facilityId, clubName, weekdays: [2,4], from, to, validFrom, validTo}
// → 201 seria z losowym PIN-em unikalnym w obrębie obiektu | 409 przy kolizji z lekcjami lub inną serią.
export async function POST(request: Request) {
  await connection();
  const who = await requireStaff(request, ["OPERATOR"]);
  if (who instanceof Response) return who;
  const read = await readJson(request);
  if ("error" in read) return read.error;
  const parsed = parseSeriesInput(read.data);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
  const input = parsed.value;

  const result = await writeTransaction(async (tx) => {
    const facility = await tx.facility.findUnique({ where: { id: input.facilityId }, select: { id: true } });
    if (!facility) return Response.json({ error: "Nie ma takiego obiektu" }, { status: 404 });

    const [blocks, existing] = await Promise.all([
      tx.schoolBlock.findMany({ where: { facilityId: input.facilityId } }),
      tx.series.findMany({ where: { facilityId: input.facilityId } }),
    ]);
    if (seriesCollidesWithSchool(input, blocks)) {
      return Response.json({ error: "Te godziny nachodzą na zajęcia szkoły" }, { status: 409 });
    }
    const clash = existing.find((s) => seriesOverlap(input, { ...s, weekdays: parseWeekdays(s.weekdays) }));
    if (clash) {
      return Response.json({ error: `W tych godzinach trenuje już ${clash.clubName}` }, { status: 409 });
    }

    return tx.series.create({
      data: {
        ...input,
        weekdays: input.weekdays.join(","),
        pin: uniquePin(
          existing.map((s) => s.pin),
          (n) => randomInt(n),
        ),
      },
      include: { facility: { select: { name: true } } },
    });
  });

  if (result instanceof Response) return result;
  return Response.json(view(result), { status: 201 });
}
