// Usunięcie blokady szkoły: dyrektor odwołuje wydarzenie (S3). Właściciel: A (dopisał C na prośbę zespołu).
import { connection } from "next/server";
import { toDate } from "@/lib/codes";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";

const error = (message: string, status: number) => Response.json({ error: message }, { status });

// DELETE /api/school-blocks/:id → 200 {id}
// Tylko jednorazowe wydarzenia od dziś. Stałego planu lekcji (bloki cotygodniowe) panel nie zmienia.
// Termin wraca do puli; rezerwacje odwołane przy dodaniu blokady zostają odwołane (mieszkańcy dostali zwrot).
// Kłódka dostaje nowy plan szkoły przy najbliższej synchronizacji.
export async function DELETE(request: Request, ctx: RouteContext<"/api/school-blocks/[id]">) {
  await connection();
  const who = await requireStaff(request, ["DYREKTOR"]);
  if (who instanceof Response) return who;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return error("Nieprawidłowy identyfikator blokady", 400);

  const block = await db.schoolBlock.findUnique({ where: { id } });
  if (!block) return error("Nie ma takiej blokady", 404);
  if (block.date == null) return error("Stałego planu lekcji nie można usunąć z panelu", 409);
  if (block.date < toDate(new Date())) return error("To wydarzenie już się odbyło", 409);

  await db.$transaction([
    db.schoolBlock.delete({ where: { id } }),
    db.facility.update({ where: { id: block.facilityId }, data: { planChangedAt: new Date() } }),
  ]);
  return Response.json({ id });
}
