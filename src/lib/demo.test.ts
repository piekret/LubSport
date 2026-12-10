import { describe, expect, it } from "vitest";
import { demoDate, nextSaturdayAfter } from "./demo";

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
