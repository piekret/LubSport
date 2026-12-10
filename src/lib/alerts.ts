import { db } from "./db";

export type LockEvent = {
  type: "OTWARCIE" | "ODMOWA" | "BLOKADA" | "BATERIA";
  detail: string;
  at: string;
};

const lowBatteryKind = "NISKA_BATERIA";
const lowBatteryMessage = "Niska bateria: wymienić w ciągu 48h, zabrać baterie CR123A";

export async function processEvents(lockId: string, events: readonly LockEvent[], battery: number): Promise<void> {
  const eventRows = events.map(({ type, detail, at }) => ({ lockId, type, detail, at: new Date(at) }));
  const lockoutAlerts = events
    .filter(({ type }) => type === "BLOKADA")
    .map(() => ({
      lockId,
      kind: "ZGADYWANIE_KODU",
      message: "Klawiatura zablokowana po 5 błędnych próbach wpisania PIN-u",
    }));

  const writes = [
    db.event.createMany({ data: eventRows }),
    db.alert.createMany({ data: lockoutAlerts }),
  ];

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

    await db.$transaction([...writes, insertLowBatteryAlert]);
    return;
  }

  await db.$transaction(writes);
}
