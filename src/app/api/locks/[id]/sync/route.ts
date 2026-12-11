// POST /api/locks/:id/sync — synchronizacja kłódki z serwerem. Właściciel: C.
// Kłódka wysyła zdarzenia z kolejki i poziom baterii, dostaje sekret obiektu,
// plan szkoły, kody cykliczne i listę unieważnionych PIN-ów, oraz `issuedAt`: czas odczytu planu z bazy.
// Ten endpoint ustawia tylko `lastSeenAt` (kontakt z serwerem). `lastSyncAt` ustawia dopiero
// POST /api/locks/:id/sync/ack, gdy zamek zapisze te dane u siebie.
// To JEDYNE miejsce, które zwraca Facility.secret (AGENTS.md, zasada 9), dlatego wymaga klucza zamka
// (src/lib/lock-auth.ts): nagłówek `Authorization: Bearer <klucz>` albo zalogowany operator.
import { processEvents } from "@/lib/alerts";
import { db } from "@/lib/db";
import { authorizeLock } from "@/lib/lock-auth";
import { parseSyncRequest, type SyncResponse } from "@/lib/lock";
import { RES } from "@/lib/status";
import { readJson, tooLarge } from "@/lib/body";

export async function POST(request: Request, ctx: RouteContext<"/api/locks/[id]/sync">) {
  const { id } = await ctx.params;
  // Klucz zamka (Bearer) albo zalogowany operator (symulator w przeglądarce). Bez tego 401 i żadnych danych.
  const denied = await authorizeLock(request);
  if (denied) return denied;

  const read = await readJson(request);
  if ("error" in read) return read.error;
  const body = read.data;
  const req = parseSyncRequest(body);
  if (req === "za-duzo") return tooLarge();
  if (!req) return Response.json({ error: "Nieprawidłowe dane synchronizacji" }, { status: 400 });

  const lock = await db.lock.findUnique({ where: { id }, include: { facility: true } });
  if (!lock) return Response.json({ error: "Nie ma takiego zamka" }, { status: 404 });

  const battery = req.battery ?? lock.battery;

  // Zapis zdarzeń + alerty ZGADYWANIE_KODU (blokada) i NISKA_BATERIA (< 20%). Logika: D.
  // Zdarzenia, które zamek już przysłał (ponowienie po zerwanym połączeniu), są pomijane po LockEvent.id.
  await processEvents(lock.id, req.events, battery);

  await db.lock.update({ where: { id: lock.id }, data: { battery, lastSeenAt: new Date() } });

  // Czas odczytu planu: zamek odeśle go w ack. Blokada dopisana później nie wygląda więc na zsynchronizowaną.
  const issuedAt = new Date();
  const [blocks, series, cancelled] = await Promise.all([
    db.schoolBlock.findMany({ where: { facilityId: lock.facilityId } }),
    db.series.findMany({ where: { facilityId: lock.facilityId } }),
    db.reservation.findMany({
      where: { facilityId: lock.facilityId, status: RES.ANULOWANA, pin: { not: null } },
      select: { pin: true },
    }),
  ]);

  const res: SyncResponse = {
    facilityId: lock.facilityId,
    facilityName: lock.facility.name,
    lockName: lock.name,
    secret: lock.facility.secret,
    battery,
    schoolBlocks: blocks.map((b) => ({ weekday: b.weekday, date: b.date, from: b.from, to: b.to })),
    series: series.map((s) => ({
      pin: s.pin,
      weekdays: s.weekdays.split(",").map(Number),
      from: s.from,
      to: s.to,
      validFrom: s.validFrom,
      validTo: s.validTo,
    })),
    revoked: cancelled.map((r) => r.pin!),
    issuedAt: issuedAt.toISOString(),
  };
  return Response.json(res);
}
