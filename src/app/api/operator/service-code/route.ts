import { connection } from "next/server";
import { generatePin, toDate, toHHMM } from "@/lib/codes";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { readJson } from "@/lib/body";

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
    select: { secret: true },
  });
  if (!facility) {
    return Response.json({ error: "Nie ma takiego obiektu" }, { status: 404 });
  }

  const now = new Date();
  const minute = now.getHours() * 60 + now.getMinutes();
  const start = minute - (minute % 15);
  // Weryfikator operuje na jednej dacie i sprawdza okna do końca doby.
  const validUntil = toHHMM(Math.min(start + 30, 24 * 60));
  const pin = generatePin(facility.secret, facilityId, toDate(now), toHHMM(start), validUntil, "serwis");

  return Response.json({ pin, validUntil }, { headers: { "Cache-Control": "no-store" } });
}
