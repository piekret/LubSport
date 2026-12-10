import { describe, expect, it } from "vitest";
import { parseSeriesInput, seriesCollidesWithSchool, seriesOverlap, uniquePin } from "./series";

const base = {
  facilityId: "sala-1",
  clubName: " KS Siatkarz ",
  weekdays: [4, 2, 2],
  from: "18:00",
  to: "19:30",
  validFrom: "2026-09-01",
  validTo: "2027-01-31",
};

describe("parseSeriesInput", () => {
  it("poprawne dane: przycięta nazwa, posortowane dni bez powtórzeń", () => {
    const r = parseSeriesInput(base);
    expect(r).toEqual({ ok: true, value: { ...base, clubName: "KS Siatkarz", weekdays: [2, 4] } });
  });
  it("dni jako tekst z bazy", () => {
    const r = parseSeriesInput({ ...base, weekdays: "2,4" });
    expect(r.ok && r.value.weekdays).toEqual([2, 4]);
  });
  it("odrzuca błędne dane", () => {
    expect(parseSeriesInput(null).ok).toBe(false);
    expect(parseSeriesInput({ ...base, clubName: "  " })).toMatchObject({ error: /klubu/ });
    expect(parseSeriesInput({ ...base, weekdays: [0, 8] })).toMatchObject({ error: /dzień/ });
    expect(parseSeriesInput({ ...base, to: "17:00" })).toMatchObject({ error: /później/ });
    expect(parseSeriesInput({ ...base, validTo: "2026-08-01" })).toMatchObject({ error: /ważności/ });
    expect(parseSeriesInput({ ...base, from: "18" })).toMatchObject({ error: /godzina/ });
  });
});

const siatkarz = { weekdays: [2, 4], from: "18:00", to: "19:30", validFrom: "2026-09-01", validTo: "2027-01-31" };

describe("kolizje serii", () => {
  it("z lekcjami w ten sam dzień tygodnia", () => {
    const lessons = [{ weekday: 2, from: "08:00", to: "15:00" }];
    expect(seriesCollidesWithSchool({ ...siatkarz, from: "14:00", to: "16:00" }, lessons)).toBe(true);
    expect(seriesCollidesWithSchool(siatkarz, lessons)).toBe(false);
    expect(seriesCollidesWithSchool({ ...siatkarz, weekdays: [3] }, [{ weekday: 3, from: "15:00", to: "18:30" }])).toBe(true);
  });
  it("jednorazowe blokady szkoły nie blokują całej serii", () => {
    expect(seriesCollidesWithSchool(siatkarz, [{ date: "2026-12-15", from: "18:00", to: "20:00" }])).toBe(false);
  });
  it("z inną serią: wspólny dzień, godziny i okres", () => {
    expect(seriesOverlap(siatkarz, { ...siatkarz, weekdays: [4], from: "19:00", to: "20:00" })).toBe(true);
    expect(seriesOverlap(siatkarz, { ...siatkarz, weekdays: [3] })).toBe(false);
    expect(seriesOverlap(siatkarz, { ...siatkarz, from: "19:30", to: "21:00" })).toBe(false);
    expect(seriesOverlap(siatkarz, { ...siatkarz, validFrom: "2027-02-01", validTo: "2027-06-30" })).toBe(false);
  });
});

describe("uniquePin", () => {
  it("6 cyfr z zerami na początku", () => {
    expect(uniquePin([], () => 42)).toBe("000042");
  });
  it("omija PIN-y już używane na obiekcie", () => {
    const seq = [246810, 246810, 135790];
    expect(uniquePin(["246810"], () => seq.shift()!)).toBe("135790");
  });
});
