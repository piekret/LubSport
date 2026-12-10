// GET /api/school-blocks/cancelled?facilityId= (dyrektor) → rezerwacje odwołane przez blokady szkoły, od najnowszych.
// Mieszkaniec też może odwołać (cancelledBy = MIESZKANIEC), więc filtrujemy. Pusty cancelledBy = starsze odwołania szkoły.
import { connection, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { CANCELLED_BY, RES } from "@/lib/status";

export async function GET(request: NextRequest) {
  await connection();
  const who = await requireStaff(request, ["DYREKTOR"]);
  if (who instanceof Response) return who;

  const facilityId = request.nextUrl.searchParams.get("facilityId");
  const rows = await db.reservation.findMany({
    where: { status: RES.ANULOWANA, NOT: { cancelledBy: CANCELLED_BY.MIESZKANIEC }, ...(facilityId ? { facilityId } : {}) },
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
