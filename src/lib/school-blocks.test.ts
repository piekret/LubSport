import { describe, expect, it } from "vitest";
import { cancellationRecipients, reservationsHitByBlock } from "./school-blocks";

const block = { date: "2026-12-15", weekday: null, from: "18:00", to: "21:00" };

const r = (id: number, from: string, to: string, status = "OPLACONA", accountId: number | null = 1, date = "2026-12-15") => ({
  id,
  date,
  from,
  to,
  status,
  accountId,
  price: 80,
});

describe("reservationsHitByBlock", () => {
  it("odwołuje opłacone i czekające na płatność, które nachodzą na blokadę", () => {
    const hit = reservationsHitByBlock(block, [
      r(1, "19:00", "20:00", "OPLACONA"),
      r(2, "17:00", "18:30", "OCZEKUJE"),
      r(3, "20:30", "22:00", "OPLACONA"),
    ]);
    expect(hit.map((x) => x.id)).toEqual([1, 2, 3]);
  });

  it("zostawia terminy stykające się z blokadą i w inne dni", () => {
    const hit = reservationsHitByBlock(block, [
      r(1, "17:00", "18:00"),
      r(2, "21:00", "22:00"),
      r(3, "19:00", "20:00", "OPLACONA", 1, "2026-12-16"),
    ]);
    expect(hit).toEqual([]);
  });

  it("nie rusza wygasłych, anulowanych ani zakończonych", () => {
    const hit = reservationsHitByBlock(block, [
      r(1, "19:00", "20:00", "WYGASLA"),
      r(2, "19:00", "20:00", "ANULOWANA"),
      r(3, "19:00", "20:00", "ZAKONCZONA"),
    ]);
    expect(hit).toEqual([]);
  });

  it("cotygodniowa blokada też odwołuje", () => {
    const weekly = { weekday: 2, date: null, from: "18:00", to: "21:00" }; // wtorek
    expect(reservationsHitByBlock(weekly, [r(1, "19:00", "20:00")]).map((x) => x.id)).toEqual([1]);
  });
});

describe("cancellationRecipients", () => {
  it("jeden mail na konto, terminy po kolei", () => {
    const out = cancellationRecipients([
      r(1, "20:00", "21:00", "OPLACONA", 5),
      { ...r(2, "18:00", "20:00", "OPLACONA", 5), price: 160 },
      r(3, "19:00", "20:00", "OPLACONA", 9),
    ]);
    expect(out).toEqual([
      {
        accountId: 5,
        items: [
          { date: "2026-12-15", from: "18:00", to: "20:00", refund: 160 },
          { date: "2026-12-15", from: "20:00", to: "21:00", refund: 80 },
        ],
      },
      { accountId: 9, items: [{ date: "2026-12-15", from: "19:00", to: "20:00", refund: 80 }] },
    ]);
  });

  it("pomija rezerwacje bez konta i nieopłacone", () => {
    expect(cancellationRecipients([r(1, "19:00", "20:00", "OPLACONA", null), r(2, "19:00", "20:00", "OCZEKUJE", 5)])).toEqual([]);
  });
});
