// POST /api/locks/:id/sync: kontakt zamka ustawia lastSeenAt (nie lastSyncAt) i zwraca issuedAt.
import { describe, expect, it, vi } from "vitest";

const update = vi.fn(async () => ({}));
const processEvents = vi.fn(async () => ({ stored: 1, duplicates: 0 }));

let sessionAccount: { role: string } | null = null;
vi.mock("@/lib/session", () => ({ currentAccount: async () => sessionAccount }));
vi.mock("@/lib/alerts", () => ({ processEvents: (...a: unknown[]) => processEvents(...(a as [])) }));
vi.mock("@/lib/db", () => ({
  db: {
    lock: {
      findUnique: async () => ({
        id: "orlik-husarska-brama",
        name: "Brama",
        facilityId: "orlik-husarska",
        battery: 80,
        facility: { name: "Orlik przy Husarskiej", secret: "s3kret" },
      }),
      update: (...a: unknown[]) => update(...(a as [])),
    },
    schoolBlock: { findMany: async () => [{ weekday: 2, date: null, from: "16:00", to: "17:00" }] },
    series: { findMany: async () => [] },
    reservation: { findMany: async () => [{ pin: "123456" }] },
  },
}));

const { POST } = await import("./route");

const KEY = "lubsport-zamek-demo"; // klucz demo poza produkcją (src/lib/lock-auth.ts)
const sync = (auth: string | null) =>
  POST(
    new Request("http://localhost/api/locks/orlik-husarska-brama/sync", {
      method: "POST",
      headers: auth === null ? {} : { authorization: auth },
      body: JSON.stringify({ events: [], battery: 50 }),
    }),
    { params: Promise.resolve({ id: "orlik-husarska-brama" }) },
  );

describe("POST /api/locks/:id/sync", () => {
  it("ustawia lastSeenAt, zwraca issuedAt i przekazuje id zdarzeń do odrzucania powtórzeń", async () => {
    const before = Date.now();
    const event = { id: "orlik-husarska-brama-1-0", type: "OTWARCIE", detail: "Rezerwacja", at: "2026-12-15T18:05:00.000Z" };
    const res = await POST(
      new Request("http://localhost/api/locks/orlik-husarska-brama/sync", {
        method: "POST",
        headers: { authorization: `Bearer ${KEY}` },
        body: JSON.stringify({ events: [event], battery: 70 }),
      }),
      { params: Promise.resolve({ id: "orlik-husarska-brama" }) },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Date.parse(body.issuedAt)).toBeGreaterThanOrEqual(before);
    expect(body).toMatchObject({ revoked: ["123456"], schoolBlocks: [{ weekday: 2, from: "16:00", to: "17:00" }] });

    const data = (update.mock.calls[0] as unknown as [{ data: Record<string, unknown> }])[0].data;
    expect(data).toMatchObject({ battery: 70, lastSeenAt: expect.any(Date) });
    expect(data).not.toHaveProperty("lastSyncAt");
    expect(processEvents).toHaveBeenCalledWith("orlik-husarska-brama", [event], 70);
  });

  it("bez nagłówka i bez logowania operatora: 401 bez sekretu i bez zapisu", async () => {
    update.mockClear();
    processEvents.mockClear();
    const res = await sync(null);
    expect(res.status).toBe(401);
    expect(await res.text()).not.toContain("s3kret");
    expect(update).not.toHaveBeenCalled();
    expect(processEvents).not.toHaveBeenCalled();
  });

  it("zły klucz: 401 bez sekretu, nawet gdy przeglądarka ma zalogowanego operatora", async () => {
    sessionAccount = { role: "OPERATOR" };
    const res = await sync("Bearer zly-klucz");
    sessionAccount = null;
    expect(res.status).toBe(401);
    expect(await res.text()).not.toContain("s3kret");
  });

  it("dobry klucz: 200 z sekretem obiektu", async () => {
    const res = await sync(`Bearer ${KEY}`);
    expect(res.status).toBe(200);
    expect((await res.json()).secret).toBe("s3kret");
  });

  it("symulator w przeglądarce: zalogowany operator bez nagłówka 200, mieszkaniec 401", async () => {
    sessionAccount = { role: "OPERATOR" };
    expect((await sync(null)).status).toBe(200);
    sessionAccount = { role: "MIESZKANIEC" };
    expect((await sync(null)).status).toBe(401);
    sessionAccount = null;
  });
});
