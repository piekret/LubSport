import { connection } from "next/server";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";

export async function GET(request: Request) {
  await connection();
  const who = await requireStaff(request, ["OPERATOR"]);
  if (who instanceof Response) return who;

  const alerts = await db.alert.findMany({
    where: { resolved: false },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

  return Response.json(alerts);
}
