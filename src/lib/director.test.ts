import { describe, expect, it } from "vitest";
import { alreadyBlocked, busyInRange, daySummary, monthGrid, pickHours, nextSaturday, upcomingEvents, weekdaysLabel, weeklyPlan, type Block } from "./director";
import type { Slot } from "./slots";

const block = (b: Partial<Block>): Block => ({
  id: 1,
  facilityId: "sala-1",
  weekday: null,
  date: null,
  from: "08:00",
  to: "15:00",
  reason: "Lekcje",
  ...b,
});

describe("director", () => {
  it("skraca ciągi dni tygodnia", () => {
    expect(weekdaysLabel([5, 1, 2, 3, 4])).toBe("pn–pt");
    expect(weekdaysLabel([1, 3, 5])).toBe("pn, śr, pt");
    expect(weekdaysLabel([1, 2, 6, 7])).toBe("pn, wt, sb, nd");
  });

  it("grupuje plan tygodnia po godzinach i powodzie", () => {
    const blocks = [1, 2, 3, 4, 5].map((wd) => block({ weekday: wd }));
    blocks.push(block({ weekday: 3, from: "15:00", to: "16:30", reason: "SKS" }));
    blocks.push(block({ date: "2026-12-19", from: "09:00", to: "14:00", reason: "Dzień otwarty" }));
    expect(weeklyPlan(blocks)).toEqual([
      { days: "pn–pt", from: "08:00", to: "15:00", reason: "Lekcje" },
      { days: "śr", from: "15:00", to: "16:30", reason: "SKS" },
    ]);
  });

  it("pokazuje tylko przyszłe wydarzenia, od najbliższego", () => {
    const blocks = [
      block({ id: 1, date: "2026-12-20" }),
      block({ id: 2, date: "2026-12-01" }),
      block({ id: 3, date: "2026-12-12" }),
      block({ id: 4, weekday: 1 }),
    ];
    expect(upcomingEvents(blocks, "2026-12-10").map((b) => b.id)).toEqual([3, 1]);
  });

  it("zlepia zajęte godziny w zakresie blokady", () => {
    const slot = (from: string, to: string, state: Slot["state"]): Slot => ({ date: "2026-12-19", from, to, state });
    const slots = [
      slot("09:00", "10:00", "wolny"),
      slot("10:00", "11:00", "zajety"),
      slot("11:00", "12:00", "zajety"),
      slot("13:00", "14:00", "zajety"),
      slot("15:00", "16:00", "zajety"),
    ];
    expect(busyInRange(slots, "2026-12-19", "09:30", "14:00")).toEqual([
      { from: "10:00", to: "12:00" },
      { from: "13:00", to: "14:00" },
    ]);
  });

  it("najbliższa sobota to nigdy dziś", () => {
    expect(nextSaturday(new Date(2026, 11, 10)).getDate()).toBe(12); // czw → sb
    expect(nextSaturday(new Date(2026, 11, 12)).getDate()).toBe(19); // sb → kolejna sb
  });

  it("rozpoznaje zakres, który szkoła już zablokowała", () => {
    const slot = (from: string, to: string, state: Slot["state"]): Slot => ({ date: "2026-12-19", from, to, state });
    const slots = [slot("09:00", "10:00", "szkola"), slot("10:00", "11:00", "szkola"), slot("11:00", "12:00", "wolny")];
    expect(alreadyBlocked(slots, "2026-12-19", "09:00", "11:00")).toBe(true);
    expect(alreadyBlocked(slots, "2026-12-19", "09:00", "12:00")).toBe(false);
  });

  it("siatka grudnia 2026 zaczyna się w poniedziałek 30.11 i ma 5 tygodni", () => {
    const weeks = monthGrid(2026, 11);
    expect(weeks).toHaveLength(5);
    expect(weeks[0][0]).toBe("2026-11-30");
    expect(weeks[0][1]).toBe("2026-12-01");
    expect(weeks[4][6]).toBe("2027-01-03");
  });

  it("liczy godziny zarezerwowane i szkolne w dniu", () => {
    const slots: Slot[] = [
      { date: "2026-12-14", from: "08:00", to: "09:00", state: "szkola" },
      { date: "2026-12-14", from: "16:00", to: "17:00", state: "zajety" },
      { date: "2026-12-14", from: "17:00", to: "18:00", state: "wolny" },
      { date: "2026-12-15", from: "16:00", to: "17:00", state: "zajety" },
    ];
    expect(daySummary(slots, "2026-12-14")).toEqual({ booked: 1, school: 1 });
  });

  it("wybiera zakres godzin dwoma kliknięciami, w obie strony", () => {
    const one = pickHours(null, "10:00");
    expect(one).toEqual({ from: "10:00", to: "11:00", anchor: "10:00" });
    expect(pickHours(one, "13:00")).toEqual({ from: "10:00", to: "14:00", anchor: null });
    expect(pickHours(one, "08:00")).toEqual({ from: "08:00", to: "11:00", anchor: null });
    expect(pickHours({ from: "08:00", to: "11:00", anchor: null }, "15:00")).toEqual({
      from: "15:00",
      to: "16:00",
      anchor: "15:00",
    });
  });
});
