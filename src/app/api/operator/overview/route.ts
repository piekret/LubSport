import { connection } from "next/server";
import { toDate, toHHMM } from "@/lib/codes";
import { db } from "@/lib/db";
import { RES } from "@/lib/status";

export async function GET() {
  await connection();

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
      locks: {
        orderBy: { id: "asc" },
        select: { id: true, name: true, battery: true, lastSyncAt: true },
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
