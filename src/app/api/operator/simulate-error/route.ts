import { connection } from "next/server";
import { generatePin, toDate, toHHMM, toMin, weekday } from "@/lib/codes";
import { db } from "@/lib/db";
import { addDays } from "@/lib/slots";
import { requireStaff } from "@/lib/session";
import { readJson } from "@/lib/body";

const quarter = 15;
const demoStart = 10 * 60;

export async function POST(request: Request) {
  await connection();
  const who = await requireStaff(request, ["OPERATOR"]);
  if (who instanceof Response) return who;

  const read = await readJson(request);
  if ("error" in read) return read.error;
  const body = read.data as { facilityId?: unknown } | null;
  const facilityId = body?.facilityId;
  if (typeof facilityId !== "string" || !facilityId.trim()) {
    return Response.json({ error: "Podaj identyfikator obiektu" }, { status: 400 });
  }

  const facility = await db.facility.findUnique({
    where: { id: facilityId },
    select: {
      secret: true,
      blocks: { select: { date: true, weekday: true, from: true, to: true } },
    },
  });
  if (!facility) {
    return Response.json({ error: "Nie ma takiego obiektu" }, { status: 404 });
  }

  const now = new Date();
  const today = toDate(now);
  const todayWeekday = weekday(now);
  const windows = facility.blocks.flatMap((block) => {
    const first = Math.ceil(toMin(block.from) / quarter) * quarter;
    const end = Math.floor(toMin(block.to) / quarter) * quarter;
    if (end - first < quarter) return [];

    const length = Math.min(2 * quarter, end - first);
    const start = Math.max(first, Math.min(demoStart, end - length));
    const dates = [];
    if (block.date && block.date >= today) dates.push(block.date);
    if (block.weekday !== null) {
      dates.push(addDays(today, (block.weekday - todayWeekday + 7) % 7));
    }

    return dates.map((date) => ({ date, from: toHHMM(start), to: toHHMM(start + length) }));
  });

  // Zegar symulatora można ustawić także na wcześniejszą godzinę tego samego dnia.
  const window = windows.sort((a, b) => a.date.localeCompare(b.date) || a.from.localeCompare(b.from))[0];
  if (!window) {
    return Response.json({ error: "Brak blokady szkolnej pasującej do symulacji" }, { status: 409 });
  }

  const { date, from, to } = window;
  const pin = generatePin(facility.secret, facilityId, date, from, to, "jednorazowy");
  return Response.json({ pin, date, from, to }, { headers: { "Cache-Control": "no-store" } });
}
