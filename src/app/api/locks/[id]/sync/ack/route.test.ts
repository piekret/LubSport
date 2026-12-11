// POST /api/locks/:id/sync/ack: lastSyncAt = issuedAt, tylko w przód. Baza w pamięci.
import { beforeEach, describe, expect, it, vi } from "vitest";

const locks = new Map<string, { id: string; lastSyncAt: Date | null }>();

let sessionAccount: { role: string } | null = null;
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/session", () => ({ currentAccount: async () => sessionAccount }));
vi.mock("@/lib/db", () => ({
  db: {
    lock: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        const l = locks.get(where.id);
        return l ? { ...l } : null;
      },
      updateMany: async ({ where, data }: { where: { id: string }; data: { lastSyncAt: Date } }) => {
        const l = locks.get(where.id);
        if (!l || (l.lastSyncAt && l.lastSyncAt >= data.lastSyncAt)) return { count: 0 };
        l.lastSyncAt = data.lastSyncAt;
        return { count: 1 };
      },
    },
  },
}));

const { POST } = await import("./route");

const KEY = "lubsport-zamek-demo"; // klucz demo poza produkcją (src/lib/lock-auth.ts)

const ack = (id: string, body: unknown, auth: string | null = `Bearer ${KEY}`) =>
  POST(
    new Request(`http://localhost/api/locks/${id}/sync/ack`, {
      method: "POST",
      headers: auth === null ? {} : { authorization: auth },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );

const T1 = "2026-12-10T13:55:00.000Z";
const T2 = "2026-12-10T14:05:00.000Z";

beforeEach(() => {
  sessionAccount = null;
  locks.clear();
  locks.set("orlik-husarska-brama", { id: "orlik-husarska-brama", lastSyncAt: null });
});

describe("POST /api/locks/:id/sync/ack", () => {
  it("pierwsze potwierdzenie ustawia lastSyncAt na issuedAt, nie na czas potwierdzenia", async () => {
    const res = await ack("orlik-husarska-brama", { issuedAt: T1 });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: "orlik-husarska-brama", lastSyncAt: T1 });
    expect(locks.get("orlik-husarska-brama")!.lastSyncAt!.toISOString()).toBe(T1);
  });

  it("tylko w przód: starsze i powtórzone potwierdzenie nie cofa czasu", async () => {
    await ack("orlik-husarska-brama", { issuedAt: T2 });
    expect(await (await ack("orlik-husarska-brama", { issuedAt: T1 })).json()).toMatchObject({ lastSyncAt: T2 });
    expect((await ack("orlik-husarska-brama", { issuedAt: T2 })).status).toBe(200);
    expect(locks.get("orlik-husarska-brama")!.lastSyncAt!.toISOString()).toBe(T2);
  });

  it("bez klucza i ze złym kluczem: 401, lastSyncAt bez zmian", async () => {
    expect((await ack("orlik-husarska-brama", { issuedAt: T1 }, null)).status).toBe(401);
    expect((await ack("orlik-husarska-brama", { issuedAt: T1 }, "Bearer zly-klucz")).status).toBe(401);
    expect(locks.get("orlik-husarska-brama")!.lastSyncAt).toBeNull();
  });

  it("nieznany zamek: 404", async () => {
    expect((await ack("nie-ma", { issuedAt: T1 })).status).toBe(404);
  });

  it("zła data, brak daty, data z przyszłości albo zły JSON: 400", async () => {
    for (const body of [{ issuedAt: "wczoraj" }, {}, { issuedAt: 123 }, { issuedAt: "2999-01-01T00:00:00.000Z" }, "{"]) {
      expect((await ack("orlik-husarska-brama", body)).status).toBe(400);
    }
    expect(locks.get("orlik-husarska-brama")!.lastSyncAt).toBeNull();
  });
});
