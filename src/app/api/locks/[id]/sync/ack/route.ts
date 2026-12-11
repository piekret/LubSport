// POST /api/locks/:id/sync/ack: zamek potwierdza, że zapisał dane z ostatniego sync. Właściciel: A.
// Body: { issuedAt } z odpowiedzi sync. Dopiero to ustawia Lock.lastSyncAt, które widzi dyrektor i operator.
// Zapisujemy issuedAt (czas odczytu planu), a nie czas potwierdzenia, i tylko w przód:
// stare albo powtórzone potwierdzenie nie cofa czasu.
import { connection } from "next/server";
import { db } from "@/lib/db";
import { authorizeLock } from "@/lib/lock-auth";

export async function POST(request: Request, ctx: RouteContext<"/api/locks/[id]/sync/ack">) {
  await connection();
  const { id } = await ctx.params;
  // Klucz zamka (Bearer) albo zalogowany operator (symulator w przeglądarce). Bez tego 401 i żadnych danych.
  const denied = await authorizeLock(request);
  if (denied) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Nieprawidłowy JSON" }, { status: 400 });
  }
  const raw = (body as { issuedAt?: unknown } | null)?.issuedAt;
  const ms = typeof raw === "string" ? Date.parse(raw) : NaN;
  // issuedAt wydaje ten sam serwer, więc czas z przyszłości to błąd albo próba oszustwa.
  if (Number.isNaN(ms) || ms > Date.now()) {
    return Response.json({ error: "Nieprawidłowa data synchronizacji" }, { status: 400 });
  }
  const issuedAt = new Date(ms);

  const lock = await db.lock.findUnique({ where: { id }, select: { id: true } });
  if (!lock) return Response.json({ error: "Nie ma takiego zamka" }, { status: 404 });

  // Warunek i zapis w jednym zapytaniu: dwa równoległe ack nie cofną czasu.
  await db.lock.updateMany({
    where: { id, OR: [{ lastSyncAt: null }, { lastSyncAt: { lt: issuedAt } }] },
    data: { lastSyncAt: issuedAt },
  });
  const now = await db.lock.findUnique({ where: { id }, select: { lastSyncAt: true } });
  return Response.json({ id, lastSyncAt: now?.lastSyncAt?.toISOString() ?? null });
}
