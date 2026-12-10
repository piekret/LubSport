import { describe, expect, it } from "vitest";
import {
  upcomingSessions,
  weekdaysPlural,
  weeksLeft,
  type CoachSeries,
} from "./coach";

const siatkarz: CoachSeries = {
  weekdays: [2, 4],
  from: "18:00",
  to: "19:30",
  validFrom: "2026-09-01",
  validTo: "2027-01-31",
};

describe("upcomingSessions", () => {
  it("podaje kolejne wtorki i czwartki od dziś", () => {
    const s = upcomingSessions(siatkarz, [], new Date(2026, 11, 10, 12, 0)); // czwartek
    expect(s.map((x) => x.date)).toEqual([
      "2026-12-10",
      "2026-12-15",
      "2026-12-17",
      "2026-12-22",
    ]);
    expect(s[0].state).toBe("nadchodzi");
  });

  it("oznacza trwający trening i pomija ten, który się skończył", () => {
    expect(
      upcomingSessions(siatkarz, [], new Date(2026, 11, 10, 18, 30))[0],
    ).toMatchObject({ date: "2026-12-10", state: "trwa" });
    expect(
      upcomingSessions(siatkarz, [], new Date(2026, 11, 10, 19, 30))[0].date,
    ).toBe("2026-12-15");
  });

  it("pokazuje trening odwołany przez wydarzenie szkoły", () => {
    const events = [
      { date: "2026-12-15", from: "17:00", to: "20:00", reason: "Jasełka" },
    ];
    const s = upcomingSessions(siatkarz, events, new Date(2026, 11, 11, 9, 0));
    expect(s[0]).toEqual({
      date: "2026-12-15",
      from: "18:00",
      to: "19:30",
      state: "odwolany",
      reason: "Jasełka",
    });
    expect(s[1].state).toBe("nadchodzi");
  });

  it("nie wychodzi poza okres ważności", () => {
    const s = upcomingSessions(siatkarz, [], new Date(2027, 0, 26, 9, 0));
    expect(s.map((x) => x.date)).toEqual(["2027-01-26", "2027-01-28"]);
    expect(
      upcomingSessions(
        { ...siatkarz, validFrom: "2027-02-01", validTo: "2027-06-30" },
        [],
        new Date(2026, 11, 10),
      )[0].date,
    ).toBe("2027-02-02");
  });

  it("liczy tygodnie do końca ważności", () => {
    expect(weeksLeft("2027-01-31", new Date(2026, 11, 10, 12))).toBe(7);
    expect(weeksLeft("2026-12-01", new Date(2026, 11, 10, 12))).toBe(0);
  });

  it("pisze dni treningów po ludzku", () => {
    expect(weekdaysPlural([4, 2])).toBe("wtorki i czwartki");
    expect(weekdaysPlural([1, 3, 5])).toBe("poniedziałki, środy i piątki");
    expect(weekdaysPlural([6])).toBe("soboty");
  });
});
