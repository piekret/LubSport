// GET /api/school-blocks/cancelled?facilityId= (dyrektor) → rezerwacje odwołane przez blokady szkoły, od najnowszych.
// Status ANULOWANA ustawia tylko POST /api/school-blocks, więc to dokładnie lista odwołań przez szkołę.
import { connection, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { RES } from "@/lib/status";

export async function GET(request: NextRequest) {
  await connection();
  const who = await requireStaff(request, ["DYREKTOR"]);
  if (who instanceof Response) return who;

  const facilityId = request.nextUrl.searchParams.get("facilityId");
  const rows = await db.reservation.findMany({
    where: { status: RES.ANULOWANA, ...(facilityId ? { facilityId } : {}) },
    orderBy: [{ date: "desc" }, { from: "desc" }],
    take: 50,
    include: { facility: { select: { name: true } } },
  });
  return Response.json(
    rows.map((r) => ({
      id: r.id,
      facilityId: r.facilityId,
      facilityName: r.facility.name,
      userName: r.userName,
      date: r.date,
      from: r.from,
      to: r.to,
      price: r.price,
    })),
  );
}
