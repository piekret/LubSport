import { describe, expect, it } from "vitest";
import { demoCancelSlots, demoDate, nextSaturdayAfter } from "./demo";
import { quoteRefund, startOf } from "./refund";

const today = new Date(2026, 11, 10, 16, 0); // czwartek 10.12

describe("demoDate", () => {
  it("bierze DEMO_DATE albo dziś", () => {
    expect(demoDate("2026-12-15", today)).toBe("2026-12-15");
    expect(demoDate(" 2026-12-15 ", today)).toBe("2026-12-15");
    expect(demoDate(undefined, today)).toBe("2026-12-10");
    expect(demoDate("", today)).toBe("2026-12-10");
  });

  it("przy złej dacie przerywa seed zamiast cicho brać dziś", () => {
    expect(() => demoDate("15.12.2026", today)).toThrow(/DEMO_DATE/);
    expect(() => demoDate("2026-02-30", today)).toThrow(/DEMO_DATE/);
  });
});

describe("nextSaturdayAfter", () => {
  it("zwraca najbliższą sobotę po dniu demo", () => {
    expect(nextSaturdayAfter("2026-12-10")).toBe("2026-12-12"); // czwartek
    expect(nextSaturdayAfter("2026-12-11")).toBe("2026-12-12"); // piątek
    expect(nextSaturdayAfter("2026-12-12")).toBe("2026-12-19"); // sobota → za tydzień
    expect(nextSaturdayAfter("2026-12-13")).toBe("2026-12-19"); // niedziela
    expect(nextSaturdayAfter("2026-12-31")).toBe("2027-01-02"); // przez Nowy Rok
  });
});

describe("demoCancelSlots", () => {
  const { partial, full } = demoCancelSlots("2026-12-15");

  it("jutro rano przed lekcjami i pojutrze wieczorem", () => {
    expect(partial).toEqual({ date: "2026-12-16", from: "07:00", to: "08:00" });
    expect(full).toEqual({ date: "2026-12-17", from: "18:00", to: "19:00" });
  });

  it("na prezentacji wieczorem: jutro rano zwrot częściowy, pojutrze pełny", () => {
    for (const hour of [17, 19, 21]) {
      const now = new Date(2026, 11, 15, hour, 0);
      const p = quoteRefund(80, startOf(partial.date, partial.from), now);
      const f = quoteRefund(80, startOf(full.date, full.from), now);
      expect(p.ok && p.refundPercent > 0 && p.refundPercent < 100).toBe(true);
      expect(f.ok && f.refundPercent).toBe(100);
    }
  });

  it("przez koniec miesiąca", () => {
    expect(demoCancelSlots("2026-12-31").partial.date).toBe("2027-01-01");
  });
});
