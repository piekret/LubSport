// POST /api/locks/:id/sync: kontakt zamka ustawia lastSeenAt (nie lastSyncAt) i zwraca issuedAt.
import { describe, expect, it, vi } from "vitest";

const update = vi.fn(async () => ({}));
const processEvents = vi.fn(async () => ({ stored: 1, duplicates: 0 }));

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

describe("POST /api/locks/:id/sync", () => {
  it("ustawia lastSeenAt, zwraca issuedAt i przekazuje id zdarzeń do odrzucania powtórzeń", async () => {
    const before = Date.now();
    const event = { id: "orlik-husarska-brama-1-0", type: "OTWARCIE", detail: "Rezerwacja", at: "2026-12-15T18:05:00.000Z" };
    const res = await POST(
      new Request("http://localhost/api/locks/orlik-husarska-brama/sync", {
        method: "POST",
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
});
