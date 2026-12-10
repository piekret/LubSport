import { connection } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  await connection();

  const alerts = await db.alert.findMany({
    where: { resolved: false },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

  return Response.json(alerts);
}
