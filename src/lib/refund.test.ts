import { describe, expect, it } from "vitest";
import { feePercentFor, quoteRefund, refundCurve, startOf } from "./refund";

const start = startOf("2026-12-12", "18:00");
const hoursBefore = (h: number, extraMin = 0) => new Date(start.getTime() - h * 3_600_000 - extraMin * 60_000);

describe("startOf", () => {
  it("składa datę i godzinę w czasie lokalnym", () => {
    expect(start.getFullYear()).toBe(2026);
    expect(start.getMonth()).toBe(11);
    expect(start.getDate()).toBe(12);
    expect(start.getHours()).toBe(18);
    expect(start.getMinutes()).toBe(0);
  });
});

describe("quoteRefund", () => {
  it("co najmniej 24 h przed: pełny zwrot", () => {
    const q = quoteRefund(100, start, hoursBefore(24));
    expect(q).toMatchObject({ ok: true, refund: 100, fee: 0, refundPercent: 100, hoursLeft: null });
    const week = quoteRefund(100, start, hoursBefore(24 * 7));
    expect(week).toMatchObject({ ok: true, refund: 100 });
  });

  it("minutę po przekroczeniu 24 h opłata już jest", () => {
    const q = quoteRefund(100, start, hoursBefore(23, 59));
    expect(q).toMatchObject({ ok: true, hoursLeft: 23, feePercent: 11, refund: 89 });
  });

  it("5 h przed zwrot jest większy niż godzinę przed (opłata rośnie z czasem)", () => {
    const five = quoteRefund(100, start, hoursBefore(5, 10));
    const one = quoteRefund(100, start, hoursBefore(1, 10));
    if (!five.ok || !one.ok) throw new Error("oba powinny dać się odwołać");
    expect(five.refund).toBeGreaterThan(one.refund);
    expect(five.feePercent).toBe(59);
    expect(one.feePercent).toBe(75);
  });

  it("w ostatniej godzinie zwrot to 20% i już nie spada", () => {
    const q = quoteRefund(200, start, hoursBefore(0, 30));
    expect(q).toMatchObject({ ok: true, feePercent: 80, refund: 40, fee: 160, nextDropAt: null });
  });

  it("po starcie nie da się odwołać", () => {
    expect(quoteRefund(100, start, start)).toMatchObject({ ok: false, reason: "started" });
    expect(quoteRefund(100, start, new Date(start.getTime() + 60_000))).toMatchObject({ ok: false });
  });

  it("mówi, kiedy i do ilu spadnie zwrot", () => {
    const q = quoteRefund(100, start, hoursBefore(5, 20));
    if (!q.ok) throw new Error("powinno dać się odwołać");
    expect(q.nextDropAt?.getTime()).toBe(hoursBefore(5).getTime());
    expect(q.nextRefundPercent).toBe(37);

    const free = quoteRefund(100, start, hoursBefore(30));
    if (!free.ok) throw new Error("powinno dać się odwołać");
    expect(free.nextDropAt?.getTime()).toBe(hoursBefore(24).getTime());
    expect(free.nextRefundPercent).toBe(89);
  });

  it("zaokrągla zwrot do pełnych złotych i opłata + zwrot = cena", () => {
    const q = quoteRefund(25, start, hoursBefore(5, 1));
    if (!q.ok) throw new Error("powinno dać się odwołać");
    expect(Number.isInteger(q.refund)).toBe(true);
    expect(q.refund + q.fee).toBe(25);
  });
});

describe("feePercentFor / refundCurve", () => {
  it("z każdą godziną opłata rośnie", () => {
    for (let h = 23; h > 0; h--) expect(feePercentFor(h - 1)).toBeGreaterThan(feePercentFor(h));
  });

  it("krzywa ma 25 punktów od 100% do 20%", () => {
    const c = refundCurve();
    expect(c).toHaveLength(25);
    expect(c[0]).toEqual({ hoursLeft: 24, refundPercent: 100 });
    expect(c.at(-1)).toEqual({ hoursLeft: 0, refundPercent: 20 });
  });
});
