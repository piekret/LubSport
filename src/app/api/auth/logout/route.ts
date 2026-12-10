// POST /api/auth/logout (Authorization: Bearer) → 200. Usuwa sesję.
import { connection } from "next/server";
import { sha256 } from "@/lib/auth";
import { db } from "@/lib/db";

export async function POST(request: Request) {
  await connection();
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (token) await db.session.deleteMany({ where: { id: sha256(token) } });
  return Response.json({ ok: true });
}
