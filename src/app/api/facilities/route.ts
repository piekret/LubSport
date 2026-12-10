import { connection } from "next/server";
import { db } from "@/lib/db";

// GET /api/facilities: lista obiektów z zamkami. Bez `secret` (zna go tylko kłódka).
export async function GET() {
  await connection();
  const facilities = await db.facility.findMany({
    select: {
      id: true,
      name: true,
      type: true,
      school: true,
      pricePerHour: true,
      district: true,
      lat: true,
      lng: true,
      locks: { select: { id: true, name: true }, orderBy: { id: "asc" } },
    },
    orderBy: { id: "asc" },
  });
  return Response.json(facilities);
}
