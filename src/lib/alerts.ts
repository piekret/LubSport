import { Prisma } from "@prisma/client";
import { db } from "./db";

export type LockEvent = {
  /** LockEvent.id z zamka. Pusty albo brak = starszy klient: zapisujemy bez sprawdzania powtórzeń. */
  id?: string;
  type: "OTWARCIE" | "ODMOWA" | "BLOKADA" | "BATERIA";
  detail: string;
  at: string;
};

const lowBatteryKind = "NISKA_BATERIA";
const lowBatteryMessage = "Niska bateria: wymienić w ciągu 48h, zabrać baterie CR123A";

const lockoutAlert = (lockId: string) => ({
  lockId,
  kind: "ZGADYWANIE_KODU",
  message: "Klawiatura zablokowana po 5 błędnych próbach wpisania PIN-u",
});

const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

/**
 * Zapisuje zdarzenia z zamka i tworzy alerty. Zdarzenie z `id`, które ten zamek już przysłał
 * (ponowiony sync po zerwanym połączeniu), jest pomijane: bez drugiego wpisu w logu i bez drugiego alertu.
 * Zwraca, ile zdarzeń zapisano, a ile było powtórzeniem.
 */
export async function processEvents(
  lockId: string,
  events: readonly LockEvent[],
  battery: number,
): Promise<{ stored: number; duplicates: number }> {
  // Prisma 6 na SQLite nie ma createMany({ skipDuplicates }), więc filtrujemy sami: najpierw znane id z bazy,
  // potem powtórzenia w samej paczce. Indeks @@unique([lockId, clientId]) łapie wyścig dwóch równoległych sync.
  const ids = [...new Set(events.map((e) => e.id).filter((id): id is string => !!id))];
  const known = ids.length
    ? await db.event.findMany({ where: { lockId, clientId: { in: ids } }, select: { clientId: true } })
    : [];
  const seen = new Set(known.map((e) => e.clientId));
  const fresh: LockEvent[] = [];
  for (const e of events) {
    if (e.id) {
      if (seen.has(e.id)) continue;
      seen.add(e.id);
    }
    fresh.push(e);
  }
  const row = (e: LockEvent) => ({ lockId, type: e.type, detail: e.detail, at: new Date(e.at), clientId: e.id || null });

  let stored = fresh.length;
  try {
    await db.$transaction([
      db.event.createMany({ data: fresh.map(row) }),
      db.alert.createMany({ data: fresh.filter((e) => e.type === "BLOKADA").map(() => lockoutAlert(lockId)) }),
    ]);
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    // Równoległy sync zapisał część zdarzeń w międzyczasie: po jednym, pomijając te, które już są (P2002).
    stored = 0;
    for (const ev of fresh) {
      try {
        await db.event.create({ data: row(ev) });
      } catch (err) {
        if (isUniqueViolation(err)) continue;
        throw err;
      }
      stored++;
      if (ev.type === "BLOKADA") await db.alert.create({ data: lockoutAlert(lockId) });
    }
  }

  if (battery < 20) {
    // SQLite serializuje zapisy. Sprawdzenie i wstawienie w jednym zapytaniu zapobiega duplikatom przy równoległym sync.
    const insertLowBatteryAlert = db.$executeRaw`
      INSERT INTO "Alert" ("lockId", "kind", "message")
      SELECT ${lockId}, ${lowBatteryKind}, ${lowBatteryMessage}
      WHERE NOT EXISTS (
        SELECT 1 FROM "Alert"
        WHERE "lockId" = ${lockId} AND "kind" = ${lowBatteryKind} AND "resolved" = 0
      )
    `;

    await insertLowBatteryAlert;
  }
  return { stored, duplicates: events.length - stored };
}
