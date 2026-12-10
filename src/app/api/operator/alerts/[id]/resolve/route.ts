import { Prisma } from "@prisma/client";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { parseId } from "@/lib/reservations";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();

  const id = parseId((await params).id);
  if (id === null || !Number.isSafeInteger(id)) {
    return Response.json({ error: "Nie ma takiego alertu" }, { status: 404 });
  }

  try {
    const alert = await db.alert.update({ where: { id }, data: { resolved: true } });
    return Response.json(alert);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return Response.json({ error: "Nie ma takiego alertu" }, { status: 404 });
    }

    throw error;
  }
}
