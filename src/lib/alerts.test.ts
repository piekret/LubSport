import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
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
  // Wszystkie migracje po kolei, żeby testowa baza miała Event.clientId i jego unikalny indeks.
  const migrations = new URL("../../prisma/migrations/", import.meta.url);
  const dirs = (await readdir(migrations, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  for (const dir of dirs) {
    const sql = (await readFile(new URL(`${dir}/migration.sql`, migrations), "utf8")).replace(/--.*$/gm, "");
    for (const statement of sql.split(";").filter((x) => x.trim())) {
      await testDb.$executeRawUnsafe(statement);
    }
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

  describe("ponowiony sync (to samo id zdarzenia)", () => {
    const blokada: LockEvent = { id: `${lockId}-1-0`, type: "BLOKADA", detail: "5 błędnych prób", at };
    const otwarcie: LockEvent = { id: `${lockId}-2-1`, type: "OTWARCIE", detail: "Rezerwacja 19:00–20:00", at };

    it("dwa razy to samo zdarzenie: jeden wpis w logu i jeden alert", async () => {
      expect(await processEvents(lockId, [blokada], 50)).toEqual({ stored: 1, duplicates: 0 });
      expect(await processEvents(lockId, [blokada], 50)).toEqual({ stored: 0, duplicates: 1 });
      expect(await testDb.event.findMany()).toMatchObject([{ lockId, clientId: blokada.id, type: "BLOKADA" }]);
      expect(await testDb.alert.count({ where: { kind: "ZGADYWANIE_KODU" } })).toBe(1);
    });

    it("ponowienie z nowym zdarzeniem w kolejce zapisuje tylko nowe", async () => {
      await processEvents(lockId, [blokada], 50);
      expect(await processEvents(lockId, [blokada, otwarcie], 50)).toEqual({ stored: 1, duplicates: 1 });
      expect((await testDb.event.findMany({ orderBy: { id: "asc" } })).map((e) => e.clientId)).toEqual([blokada.id, otwarcie.id]);
    });

    it("powtórzenie w jednej paczce zapisuje się raz", async () => {
      await processEvents(lockId, [otwarcie, otwarcie], 50);
      expect(await testDb.event.count()).toBe(1);
    });

    it("dwa równoległe sync z tą samą kolejką: każde zdarzenie raz, jeden alert", async () => {
      await Promise.all([processEvents(lockId, [blokada, otwarcie], 50), processEvents(lockId, [blokada, otwarcie], 50)]);
      expect(await testDb.event.count()).toBe(2);
      expect(await testDb.alert.count({ where: { kind: "ZGADYWANIE_KODU" } })).toBe(1);
    });

    it("to samo id z innego zamka to inne zdarzenie", async () => {
      await processEvents(lockId, [otwarcie], 50);
      await processEvents("orlik-husarska-zaplecze", [otwarcie], 50);
      expect(await testDb.event.count()).toBe(2);
    });

    it("zdarzenia bez id (starszy klient) zapisują się jak dawniej", async () => {
      const bezId = { type: "ODMOWA", detail: "Kod nieważny", at } as LockEvent;
      await processEvents(lockId, [bezId, bezId], 50);
      expect(await testDb.event.count()).toBe(2);
    });
  });
});
