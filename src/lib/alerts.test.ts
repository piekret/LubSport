import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { processEvents, type LockEvent } from "./alerts";

vi.mock("./db", () => ({
  get db() {
    return testDb;
  },
}));

let directory: string;
let testDb: PrismaClient;
const lockId = "orlik-husarska-brama";
const at = "2026-12-15T18:05:00.000Z";

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "lubsport-alerts-"));
  testDb = new PrismaClient({ datasourceUrl: `file:${join(directory, "test.db")}` });
  const migration = new URL("../../prisma/migrations/20261210103215_init/migration.sql", import.meta.url);
  const sql = await readFile(migration, "utf8");
  for (const statement of sql.split(";").slice(0, -1)) {
    await testDb.$executeRawUnsafe(statement);
  }
});

beforeEach(async () => {
  await testDb.$transaction([testDb.event.deleteMany(), testDb.alert.deleteMany()]);
});

afterAll(async () => {
  await testDb?.$disconnect();
  if (directory) await rm(directory, { recursive: true, force: true });
});

describe("processEvents", () => {
  it("zapisuje zdarzenia z czasem z kolejki i tworzy alert tylko dla blokady", async () => {
    const events: LockEvent[] = [
      { type: "OTWARCIE", detail: "Poprawny PIN", at },
      { type: "ODMOWA", detail: "Kod nieważny", at },
      { type: "BLOKADA", detail: "Pięć błędnych prób", at },
    ];

    await processEvents(lockId, events, 50);

    expect(await testDb.event.findMany({ orderBy: { id: "asc" } })).toMatchObject(
      events.map((event) => ({ ...event, lockId, at: new Date(event.at) })),
    );
    expect(await testDb.alert.findMany()).toMatchObject([
      { lockId, kind: "ZGADYWANIE_KODU", resolved: false },
    ]);
  });

  it("tworzy alert baterii przy 19%, a przy 20% go nie tworzy", async () => {
    await processEvents(lockId, [], 20);
    expect(await testDb.alert.count()).toBe(0);

    await processEvents(lockId, [], 19);
    expect(await testDb.alert.findMany()).toMatchObject([
      {
        lockId,
        kind: "NISKA_BATERIA",
        message: "Niska bateria: wymienić w ciągu 48h, zabrać baterie CR123A",
        resolved: false,
      },
    ]);
  });

  it("zostawia jeden otwarty alert baterii na zamek przy ponownej i równoległej synchronizacji", async () => {
    await Promise.all([processEvents(lockId, [], 15), processEvents(lockId, [], 15)]);
    await processEvents(lockId, [], 15);
    const otherLock = "orlik-2-brama";
    await processEvents(otherLock, [], 15);

    const openBatteryAlerts = { kind: "NISKA_BATERIA", resolved: false };
    expect(await testDb.alert.count({ where: { ...openBatteryAlerts, lockId } })).toBe(1);
    expect(await testDb.alert.count({ where: { ...openBatteryAlerts, lockId: otherLock } })).toBe(1);

    await testDb.alert.updateMany({ where: { ...openBatteryAlerts, lockId }, data: { resolved: true } });
    await processEvents(lockId, [], 15);
    expect(await testDb.alert.count({ where: { ...openBatteryAlerts, lockId } })).toBe(1);
  });
});
