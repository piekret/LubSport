// POST /api/locks/:id/sync — synchronizacja kłódki z serwerem. Właściciel: C.
// Kłódka wysyła zdarzenia z kolejki i poziom baterii, dostaje sekret obiektu,
// plan szkoły, kody cykliczne i listę unieważnionych PIN-ów.
// To JEDYNE miejsce, które zwraca Facility.secret (AGENTS.md, zasada 9).
import { db } from "@/lib/db";
import { parseSyncRequest, type SyncResponse } from "@/lib/lock";

export async function POST(request: Request, ctx: RouteContext<"/api/locks/[id]/sync">) {
  const { id } = await ctx.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Nieprawidłowy JSON" }, { status: 400 });
  }
  const req = parseSyncRequest(body);
  if (!req) return Response.json({ error: "Nieprawidłowe dane synchronizacji" }, { status: 400 });

  const lock = await db.lock.findUnique({ where: { id }, include: { facility: true } });
  if (!lock) return Response.json({ error: "Nie ma takiego zamka" }, { status: 404 });

  const battery = req.battery ?? lock.battery;

  // TODO(D): gdy będzie gotowe src/lib/alerts.ts, zastąpić ten blok wywołaniem
  //   await processEvents(lock.id, req.events, battery)
  // (zapis zdarzeń + alerty ZGADYWANIE_KODU i NISKA_BATERIA).
  if (req.events.length > 0) {
    await db.event.createMany({
      data: req.events.map((e) => ({ lockId: lock.id, type: e.type, detail: e.detail, at: new Date(e.at) })),
    });
  }

  await db.lock.update({ where: { id: lock.id }, data: { battery, lastSyncAt: new Date() } });

  const [blocks, series, cancelled] = await Promise.all([
    db.schoolBlock.findMany({ where: { facilityId: lock.facilityId } }),
    db.series.findMany({ where: { facilityId: lock.facilityId } }),
    db.reservation.findMany({
      where: { facilityId: lock.facilityId, status: "ANULOWANA", pin: { not: null } },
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
  };
  return Response.json(res);
}
