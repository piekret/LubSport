// Trasa POST /api/me/reservations/:id/cancel na bazie w pamięci: kto może odwołać, kiedy i ile razy.
// Zwrot liczy prawdziwe src/lib/refund.ts; podmienione są tylko baza, sesja, maile i `after` z Next.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Row = {
  id: number;
  accountId: number | null;
  status: string;
  date: string;
  from: string;
  to: string;
  price: number;
  refund?: number | null;
  cancelledBy?: string | null;
  cancelledAt?: Date | null;
};

const store = new Map<number, Row>();
let me: { id: number } | null = null;
const notify = vi.fn();

vi.mock("next/server", () => ({
  connection: async () => {},
  after: (fn: () => unknown) => void fn(),
}));
vi.mock("@/lib/session", () => ({ currentAccount: async () => me }));
vi.mock("@/lib/notify", () => ({ notifyCancelledByResident: (id: number) => notify(id) }));
vi.mock("@/lib/db", () => ({
  db: {
    reservation: {
      findFirst: async () => null, // expireOverdue: nic do wygaszenia
      updateMany: async ({ where, data }: { where: { id?: number; status?: string }; data: Partial<Row> }) => {
        // Jak w SQLite: warunek i zapis naraz, więc drugie równoległe kliknięcie dostaje count 0.
        const r = where.id != null ? store.get(where.id) : undefined;
        if (!r || (where.status && r.status !== where.status)) return { count: 0 };
        Object.assign(r, data);
        return { count: 1 };
      },
      findUnique: async ({ where }: { where: { id: number } }) => {
        const r = store.get(where.id);
        return r ? { ...r } : null;
      },
    },
  },
}));

const { POST } = await import("./route");

const ANNA = 1;
const OTHER = 2;
const NOW = new Date(2026, 11, 15, 19, 0); // wtorek 15.12, 19:00 (prezentacja)

const cancel = (id: number | string) =>
  POST(new Request(`http://localhost/api/me/reservations/${id}/cancel`, { method: "POST" }), {
    params: Promise.resolve({ id: String(id) }),
  });

const add = (r: Partial<Row> & { id: number }) =>
  store.set(r.id, { accountId: ANNA, status: "OPLACONA", date: "2026-12-17", from: "18:00", to: "19:00", price: 80, ...r });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  store.clear();
  notify.mockClear();
  me = { id: ANNA };
});
afterEach(() => vi.useRealTimers());

describe("POST /api/me/reservations/:id/cancel", () => {
  it("ponad 24 h przed startem: pełny zwrot, ANULOWANA przez mieszkańca, mail", async () => {
    add({ id: 10 });
    const res = await cancel(10);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: 10, status: "ANULOWANA", price: 80, refund: 80, fee: 0, feePercent: 0 });
    expect(store.get(10)).toMatchObject({ status: "ANULOWANA", refund: 80, cancelledBy: "MIESZKANIEC" });
    expect(notify).toHaveBeenCalledWith(10);
  });

  it("jutro rano (12 h przed): zwrot częściowy", async () => {
    add({ id: 11, date: "2026-12-16", from: "07:00", to: "08:00" });
    const body = await (await cancel(11)).json();
    expect(body.refund).toBeGreaterThan(0);
    expect(body.refund).toBeLessThan(80);
    expect(body.refund + body.fee).toBe(80);
  });

  it("drugie odwołanie tej samej rezerwacji: 409 i bez drugiego zwrotu", async () => {
    add({ id: 12 });
    expect((await cancel(12)).status).toBe(200);
    const again = await cancel(12);
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ error: "Tej rezerwacji nie można już odwołać" });
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it("dwa kliknięcia naraz: jedno 200, drugie 409", async () => {
    add({ id: 13 });
    const statuses = (await Promise.all([cancel(13), cancel(13)])).map((r) => r.status).sort();
    expect(statuses).toEqual([200, 409]);
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it("cudza rezerwacja: 404 (nie zdradzamy, że istnieje) i nic się nie zmienia", async () => {
    add({ id: 14, accountId: OTHER });
    const res = await cancel(14);
    expect(res.status).toBe(404);
    expect(store.get(14)!.status).toBe("OPLACONA");
    expect(notify).not.toHaveBeenCalled();
  });

  it("rezerwacja bez konta (plan B „jako Anna”) też jest cudza", async () => {
    add({ id: 15, accountId: null });
    expect((await cancel(15)).status).toBe(404);
  });

  it("po starcie: 409, rezerwacja zostaje opłacona", async () => {
    add({ id: 16, date: "2026-12-15", from: "18:30", to: "20:00" });
    const res = await cancel(16);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "Rezerwacja już trwa albo się skończyła" });
    expect(store.get(16)!.status).toBe("OPLACONA");
  });

  it("dokładnie w chwili startu też już 409", async () => {
    add({ id: 17, date: "2026-12-15", from: "19:00", to: "20:00" });
    expect((await cancel(17)).status).toBe(409);
  });

  it("odwołana przez szkołę, nieopłacona albo zakończona: 409", async () => {
    add({ id: 18, status: "ANULOWANA", cancelledBy: "SZKOLA" });
    add({ id: 19, status: "OCZEKUJE" });
    add({ id: 20, status: "ZAKONCZONA" });
    for (const id of [18, 19, 20]) expect((await cancel(id)).status).toBe(409);
  });

  it("bez logowania: 401", async () => {
    add({ id: 21 });
    me = null;
    expect((await cancel(21)).status).toBe(401);
    expect(store.get(21)!.status).toBe("OPLACONA");
  });

  it("zły numer: 400, nieistniejący: 404", async () => {
    expect((await cancel("abc")).status).toBe(400);
    expect((await cancel(999)).status).toBe(404);
  });
});
