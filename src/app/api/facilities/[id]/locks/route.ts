// GET /api/facilities/:id/locks (dyrektor) → zamki obiektu z czasem ostatniej POTWIERDZONEJ synchronizacji.
// Panel pokazuje „Brama · dziś, 14:55” i odświeża co 3 s, gdy dyrektor udostępnia zamkowi hotspot.
// Bez sekretu obiektu (AGENTS.md, zasada 9). Właściciel: A.
import { connection } from "next/server";
import { db } from "@/lib/db";
import { ROLE } from "@/lib/roles";
import { requireStaff } from "@/lib/session";

export type FacilityLocks = {
  /** Ostatnia zmiana blokad szkoły; zamek z wcześniejszym lastSyncAt ma stary plan. */
  planChangedAt: string | null;
  locks: { id: string; name: string; lastSyncAt: string | null }[];
};

export async function GET(request: Request, ctx: RouteContext<"/api/facilities/[id]/locks">) {
  await connection();
  const who = await requireStaff(request, [ROLE.DYREKTOR]);
  if (who instanceof Response) return who;

  const { id } = await ctx.params;
  const facility = await db.facility.findUnique({
    where: { id },
    select: {
      planChangedAt: true,
      locks: { select: { id: true, name: true, lastSyncAt: true }, orderBy: { id: "asc" } },
    },
  });
  if (!facility) return Response.json({ error: "Nie ma takiego obiektu" }, { status: 404 });

  const body: FacilityLocks = {
    planChangedAt: facility.planChangedAt?.toISOString() ?? null,
    locks: facility.locks.map((l) => ({ id: l.id, name: l.name, lastSyncAt: l.lastSyncAt?.toISOString() ?? null })),
  };
  return Response.json(body);
}
