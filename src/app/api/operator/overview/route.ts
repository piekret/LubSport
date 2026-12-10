import { connection } from "next/server";
import { toDate, toHHMM } from "@/lib/codes";
import { db } from "@/lib/db";
import { RES } from "@/lib/status";
import { requireStaff } from "@/lib/session";

export async function GET(request: Request) {
  await connection();
  const who = await requireStaff(request, ["OPERATOR"]);
  if (who instanceof Response) return who;

  const now = new Date();
  const date = toDate(now);
  const time = toHHMM(now.getHours() * 60 + now.getMinutes());

  const facilities = await db.facility.findMany({
    orderBy: { id: "asc" },
    select: {
      id: true,
      name: true,
      type: true,
      school: true,
      district: true,
      lat: true, // pinezki na mapie operatora
      lng: true,
      locks: {
        orderBy: { id: "asc" },
        select: { id: true, name: true, battery: true, lastSyncAt: true, lastSeenAt: true },
      },
      reservations: {
        where: { status: RES.OPLACONA, date, from: { lte: time }, to: { gt: time } },
        orderBy: [{ from: "asc" }, { id: "asc" }],
        take: 1,
        select: { id: true, userName: true, date: true, from: true, to: true },
      },
    },
  });

  return Response.json(
    facilities.map(({ reservations, ...facility }) => ({
      ...facility,
      currentReservation: reservations[0] ?? null,
    })),
  );
}
