// Limity zamówień: 10 żądań z IP w 10 min (składanie, płatność, porzucenie) i najwyżej 2 nieopłacone zamówienia
// naraz z jednego IP albo na jedno konto. Baza w pamięci, limitery prawdziwe.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Row = { orderId: string; accountId: number | null; status: string; expiresAt: Date };
const rows: Row[] = [];
let account: { id: number; email: string } | null = null;

vi.mock("next/server", () => ({ connection: async () => {}, after: () => {} }));
vi.mock("@/lib/session", () => ({ currentAccount: async () => account }));
vi.mock("@/lib/reservations", () => ({ expireOverdue: async () => {}, expirySeconds: () => 900 }));
vi.mock("@/lib/order-view", async (orig) => ({
  ...(await orig<typeof import("@/lib/order-view")>()),
  getOrderView: async () => null,
}));
vi.mock("@/lib/db", () => {
  const tx = {
    facility: { findUnique: async () => ({ id: "orlik", pricePerHour: 100 }) },
    schoolBlock: { findMany: async () => [] },
    series: { findMany: async () => [] },
    reservation: {
      findMany: async () => [],
      create: async ({ data }: { data: Row }) => rows.push({ ...data }),
    },
  };
  type Where = { status: string; expiresAt: { gt: Date }; OR: ({ orderId: { in: string[] } } | { accountId: number })[] };
  return {
    writeTransaction: (fn: (t: typeof tx) => unknown) => fn(tx),
    db: {
      reservation: {
        findMany: async ({ where }: { where: Where }) =>
          rows.filter(
            (r) =>
              r.status === where.status &&
              r.expiresAt > where.expiresAt.gt &&
              where.OR.some((c) => ("accountId" in c ? r.accountId === c.accountId : c.orderId.in.includes(r.orderId))),
          ),
        findFirst: async () => null,
      },
    },
  };
});

const { resetRateLimits } = await import("@/lib/rate-limit");
const { forgetOrders } = await import("@/lib/order-limits");
const create = (await import("./route")).POST;
const pay = (await import("./[id]/pay/route")).POST;
const abandon = (await import("./[id]/abandon/route")).POST;

let hour = 8;
const order = (ip: string, body?: object) =>
  create(
    new Request("http://localhost/api/orders", {
      method: "POST",
      headers: { "x-real-ip": ip, "content-type": "application/json" },
      body: JSON.stringify(body ?? { facilityId: "orlik", userName: "Ola", slots: [{ date: "2030-01-08", from: `${++hour}:00`.padStart(5, "0"), to: `${hour + 1}:00`.padStart(5, "0") }] }),
    }),
  );
type OrderAction = (request: Request, ctx: never) => Promise<Response>;
const onOrder = (fn: OrderAction, ip: string) =>
  fn(new Request("http://localhost/api/orders/x/pay", { method: "POST", headers: { "x-real-ip": ip } }), {
    params: Promise.resolve({ id: "nie-ma" }),
  } as never);

beforeEach(() => {
  // „Dziś” = pon 7.01.2030, żeby terminy 8.01.2030 mieściły się w 30 dniach do przodu.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2030, 0, 7, 7, 0) });
  vi.stubEnv("TRUST_PROXY", "1");
  resetRateLimits();
  forgetOrders();
  rows.length = 0;
  account = null;
  hour = 8;
});

afterEach(() => vi.useRealTimers());

describe("POST /api/orders", () => {
  it("11. próba z jednego IP w 10 min → 429 z Retry-After, inne IP działa", async () => {
    for (let i = 0; i < 10; i++) expect((await order("1.1.1.1", { facilityId: "orlik" })).status).toBe(400);
    const res = await order("1.1.1.1", { facilityId: "orlik" });
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect((await order("2.2.2.2", { facilityId: "orlik" })).status).toBe(400);
  });

  it("trzecie nieopłacone zamówienie z jednego IP → 429 z Retry-After; inne IP może zamówić", async () => {
    expect((await order("1.1.1.1")).status).toBe(201);
    expect((await order("1.1.1.1")).status).toBe(201);
    const res = await order("1.1.1.1");
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect((await res.json()).error).toMatch(/nieopłacone zamówienia/);
    expect((await order("2.2.2.2")).status).toBe(201);
  });

  it("po opłaceniu albo wygaśnięciu można złożyć kolejne", async () => {
    await order("1.1.1.1");
    await order("1.1.1.1");
    rows[0].status = "OPLACONA";
    expect((await order("1.1.1.1")).status).toBe(201);
  });

  it("na jedno konto najwyżej 2 nieopłacone, nawet z różnych IP", async () => {
    account = { id: 7, email: "ola@lubsport.test" };
    expect((await order("1.1.1.1")).status).toBe(201);
    expect((await order("2.2.2.2")).status).toBe(201);
    expect((await order("3.3.3.3")).status).toBe(429);
  });

  it("termin dalej niż 30 dni do przodu → 400, nic nie powstaje", async () => {
    const far = { facilityId: "orlik", userName: "Ola", slots: [{ date: "2030-02-07", from: "10:00", to: "11:00" }] };
    const res = await order("1.1.1.1", far);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/najwyżej 30 dni do przodu/);
    expect(rows).toHaveLength(0);
    const ok = { ...far, slots: [{ date: "2030-02-06", from: "10:00", to: "11:00" }] };
    expect((await order("1.1.1.1", ok)).status).toBe(201);
  });
});

describe("POST /api/orders/:id/pay i /abandon", () => {
  it("11. żądanie z jednego IP w 10 min → 429 z Retry-After", async () => {
    for (const fn of [pay, abandon] as OrderAction[]) {
      for (let i = 0; i < 10; i++) expect((await onOrder(fn, "1.1.1.1")).status).toBe(404);
      const res = await onOrder(fn, "1.1.1.1");
      expect(res.status).toBe(429);
      expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
      expect((await onOrder(fn, "2.2.2.2")).status).toBe(404);
    }
  });
});
