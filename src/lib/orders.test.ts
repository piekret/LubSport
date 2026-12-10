import { describe, expect, it } from "vitest";
import { hasInternalOverlap, mergeSlots, orderStatus } from "./orders";

const s = (date: string, from: string, to: string) => ({ date, from, to });

describe("mergeSlots", () => {
  it("łączy sąsiednie godziny tego samego dnia w jeden blok", () => {
    expect(mergeSlots([s("2026-12-15", "18:00", "19:00"), s("2026-12-15", "17:00", "18:00")])).toEqual([
      s("2026-12-15", "17:00", "19:00"),
    ]);
  });

  it("nie łączy godzin z przerwą ani z różnych dni", () => {
    expect(
      mergeSlots([s("2026-12-15", "17:00", "18:00"), s("2026-12-15", "19:00", "20:00"), s("2026-12-16", "18:00", "19:00")]),
    ).toEqual([s("2026-12-15", "17:00", "18:00"), s("2026-12-15", "19:00", "20:00"), s("2026-12-16", "18:00", "19:00")]);
  });

  it("dzieli blok dłuższy niż 4 h, bo kłódka nie rozpozna dłuższego okna", () => {
    const hours = ["15", "16", "17", "18", "19"].map((h) => s("2026-12-15", `${h}:00`, `${Number(h) + 1}:00`));
    expect(mergeSlots(hours)).toEqual([s("2026-12-15", "15:00", "19:00"), s("2026-12-15", "19:00", "20:00")]);
  });

  it("pomija duplikaty", () => {
    expect(mergeSlots([s("2026-12-15", "17:00", "18:00"), s("2026-12-15", "17:00", "18:00")])).toEqual([
      s("2026-12-15", "17:00", "18:00"),
    ]);
  });
});

describe("hasInternalOverlap", () => {
  it("wykrywa nachodzące przedziały w jednym zamówieniu", () => {
    expect(hasInternalOverlap([s("2026-12-15", "17:00", "19:00"), s("2026-12-15", "18:00", "19:00")])).toBe(true);
    expect(hasInternalOverlap([s("2026-12-15", "17:00", "18:00"), s("2026-12-15", "18:00", "19:00")])).toBe(false);
  });
});

describe("orderStatus", () => {
  it("czeka, dopóki jakakolwiek rezerwacja czeka na płatność", () => {
    expect(orderStatus(["OCZEKUJE", "OCZEKUJE"])).toBe("OCZEKUJE");
  });
  it("wygasło, gdy wszystkie wygasły", () => {
    expect(orderStatus(["WYGASLA", "WYGASLA"])).toBe("WYGASLA");
  });
  it("opłacone, nawet gdy jeden termin się już zakończył albo szkoła go anulowała", () => {
    expect(orderStatus(["OPLACONA", "ZAKONCZONA", "ANULOWANA"])).toBe("OPLACONA");
  });
});
