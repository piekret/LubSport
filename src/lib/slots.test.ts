import { describe, expect, it } from "vitest";
import {
  addDays,
  blockAppliesOn,
  buildWeek,
  clockOf,
  collidesWithReservations,
  collidesWithSchool,
  collidesWithSeries,
  hasStarted,
  beyondHorizon,
  isValidDate,
  isValidTime,
  overlaps,
  parseWeekdays,
  validateRange,
} from "./slots";

describe("overlaps", () => {
  it("wykrywa częściowe nakładanie", () => {
    expect(overlaps("18:00", "19:00", "18:30", "19:30")).toBe(true);
    expect(overlaps("18:30", "19:30", "18:00", "19:00")).toBe(true);
  });
  it("wykrywa zawieranie się przedziałów", () => {
    expect(overlaps("08:00", "15:00", "10:00", "11:00")).toBe(true);
    expect(overlaps("10:00", "11:00", "08:00", "15:00")).toBe(true);
  });
  it("przedziały stykające się końcami nie kolidują", () => {
    expect(overlaps("14:00", "15:00", "15:00", "16:00")).toBe(false);
    expect(overlaps("15:00", "16:00", "14:00", "15:00")).toBe(false);
  });
  it("rozłączne przedziały nie kolidują", () => {
    expect(overlaps("06:00", "07:00", "20:00", "21:00")).toBe(false);
  });
});

// 2026-12-14 to poniedziałek.
const lessons = [1, 2, 3, 4, 5].map((weekday) => ({ weekday, from: "08:00", to: "15:00" }));

describe("blokady szkolne", () => {
  it("blok cotygodniowy działa po dniu tygodnia", () => {
    expect(blockAppliesOn({ weekday: 1, from: "08:00", to: "15:00" }, "2026-12-14")).toBe(true);
    expect(blockAppliesOn({ weekday: 1, from: "08:00", to: "15:00" }, "2026-12-15")).toBe(false);
  });
  it("blok jednorazowy działa po dacie", () => {
    expect(blockAppliesOn({ date: "2026-12-19", from: "10:00", to: "14:00" }, "2026-12-19")).toBe(true);
    expect(blockAppliesOn({ date: "2026-12-19", from: "10:00", to: "14:00" }, "2026-12-26")).toBe(false);
  });
  it("collidesWithSchool: lekcje w dzień roboczy, wolny weekend", () => {
    expect(collidesWithSchool({ date: "2026-12-14", from: "14:00", to: "15:00" }, lessons)).toBe(true);
    expect(collidesWithSchool({ date: "2026-12-14", from: "15:00", to: "16:00" }, lessons)).toBe(false);
    expect(collidesWithSchool({ date: "2026-12-19", from: "10:00", to: "11:00" }, lessons)).toBe(false);
  });
});

describe("collidesWithReservations", () => {
  const res = [{ date: "2026-12-15", from: "19:00", to: "20:00" }];
  it("ta sama data i godziny → kolizja", () => {
    expect(collidesWithReservations({ date: "2026-12-15", from: "19:00", to: "20:00" }, res)).toBe(true);
  });
  it("inna data → brak kolizji", () => {
    expect(collidesWithReservations({ date: "2026-12-16", from: "19:00", to: "20:00" }, res)).toBe(false);
  });
});

describe("buildWeek", () => {
  const week = buildWeek(
    "2026-12-14",
    [...lessons, { date: "2026-12-19", from: "10:00", to: "12:00" }],
    [{ date: "2026-12-15", from: "19:00", to: "21:00" }],
  );
  const at = (date: string, from: string) => week.find((s) => s.date === date && s.from === from)!;

  it("7 dni × 16 slotów (06:00–22:00)", () => {
    expect(week).toHaveLength(7 * 16);
    expect(week[0]).toEqual({ date: "2026-12-14", from: "06:00", to: "07:00", state: "wolny" });
    expect(week.at(-1)).toMatchObject({ date: "2026-12-20", from: "21:00", to: "22:00" });
  });
  it("lekcje → szkola, po lekcjach → wolny", () => {
    expect(at("2026-12-14", "08:00").state).toBe("szkola");
    expect(at("2026-12-14", "14:00").state).toBe("szkola");
    expect(at("2026-12-14", "15:00").state).toBe("wolny");
  });
  it("rezerwacja 2h zajmuje dwa sloty", () => {
    expect(at("2026-12-15", "19:00").state).toBe("zajety");
    expect(at("2026-12-15", "20:00").state).toBe("zajety");
    expect(at("2026-12-15", "21:00").state).toBe("wolny");
  });
  it("blokada jednorazowa w sobotę", () => {
    expect(at("2026-12-19", "10:00").state).toBe("szkola");
    expect(at("2026-12-19", "12:00").state).toBe("wolny");
  });
  it("szkoła ma pierwszeństwo przed rezerwacją", () => {
    const w = buildWeek("2026-12-14", lessons, [{ date: "2026-12-14", from: "10:00", to: "11:00" }]);
    expect(w.find((s) => s.from === "10:00")!.state).toBe("szkola");
  });
});

describe("serie klubowe", () => {
  // KS Siatkarz: wt i czw 18:00–19:30, semestr zimowy.
  const siatkarz = [
    { weekdays: [2, 4], from: "18:00", to: "19:30", validFrom: "2026-09-01", validTo: "2027-01-31" },
  ];
  it("parseWeekdays", () => {
    expect(parseWeekdays("2,4")).toEqual([2, 4]);
    expect(parseWeekdays(" 1, 3 ,x,9")).toEqual([1, 3]);
  });
  it("koliduje we wtorek w godzinach klubu, nie w środę", () => {
    expect(collidesWithSeries({ date: "2026-12-15", from: "19:00", to: "20:00" }, siatkarz)).toBe(true);
    expect(collidesWithSeries({ date: "2026-12-15", from: "19:30", to: "20:30" }, siatkarz)).toBe(false);
    expect(collidesWithSeries({ date: "2026-12-16", from: "18:00", to: "19:00" }, siatkarz)).toBe(false);
  });
  it("poza okresem ważności nie koliduje", () => {
    expect(collidesWithSeries({ date: "2027-02-02", from: "18:00", to: "19:00" }, siatkarz)).toBe(false);
  });
  it("buildWeek: godziny klubu są zajęte", () => {
    const w = buildWeek("2026-12-14", lessons, [], siatkarz);
    const st = (date: string, from: string) => w.find((s) => s.date === date && s.from === from)!.state;
    expect(st("2026-12-15", "18:00")).toBe("zajety");
    expect(st("2026-12-15", "19:00")).toBe("zajety");
    expect(st("2026-12-15", "20:00")).toBe("wolny");
    expect(st("2026-12-16", "18:00")).toBe("wolny");
    expect(st("2026-12-17", "18:00")).toBe("zajety");
  });
});

describe("validateRange", () => {
  const ok = { date: "2026-12-15", from: "19:00", to: "20:00" };
  it("poprawny przedział", () => {
    expect(validateRange(ok)).toBeNull();
    expect(validateRange({ ...ok, from: "18:15", to: "22:00" })).toBeNull();
  });
  it("odrzuca złe formaty", () => {
    expect(validateRange({ ...ok, date: "15.12.2026" })).toMatch(/data/);
    expect(validateRange({ ...ok, from: 19 })).toMatch(/godzina/);
  });
  it("koniec po początku", () => {
    expect(validateRange({ ...ok, to: "19:00" })).toMatch(/późniejsza/);
  });
  it("tylko pełne kwadranse (inaczej kłódka nie rozpozna PIN-u)", () => {
    expect(validateRange({ ...ok, from: "19:10" })).toMatch(/kwadrans/);
  });
  it("najwyżej 4h", () => {
    expect(validateRange({ ...ok, from: "14:00", to: "18:15" })).toMatch(/4 godziny/);
    expect(validateRange({ ...ok, from: "14:00", to: "18:00" })).toBeNull();
  });
  it("w godzinach otwarcia 06:00–22:00", () => {
    expect(validateRange({ ...ok, from: "21:00", to: "22:30" })).toMatch(/czynny/);
    expect(validateRange({ ...ok, from: "05:00", to: "06:00" })).toMatch(/czynny/);
  });
});

describe("clockOf / hasStarted", () => {
  const now = new Date(2026, 11, 15, 19, 5); // wt 15.12 19:05
  it("clockOf", () => {
    expect(clockOf(now)).toEqual({ date: "2026-12-15", time: "19:05" });
    expect(clockOf(new Date(2027, 0, 1, 6, 0))).toEqual({ date: "2027-01-01", time: "06:00" });
  });
  it("hasStarted: wcześniejszy dzień i już trwający slot tak, późniejszy nie", () => {
    expect(hasStarted({ date: "2026-12-14", from: "20:00", to: "21:00" }, now)).toBe(true);
    expect(hasStarted({ date: "2026-12-15", from: "19:00", to: "20:00" }, now)).toBe(true);
    expect(hasStarted({ date: "2026-12-15", from: "19:15", to: "20:00" }, now)).toBe(false);
    expect(hasStarted({ date: "2026-12-16", from: "06:00", to: "07:00" }, now)).toBe(false);
  });
  it("beyondHorizon: 30 dni od dziś można, 31. dnia już nie (także przez koniec roku)", () => {
    expect(beyondHorizon({ date: "2027-01-14", from: "21:00", to: "22:00" }, now)).toBe(false);
    expect(beyondHorizon({ date: "2027-01-15", from: "06:00", to: "07:00" }, now)).toBe(true);
    expect(beyondHorizon({ date: "2026-12-15", from: "20:00", to: "21:00" }, now)).toBe(false);
  });
});

describe("daty i walidacja", () => {
  it("addDays przechodzi przez koniec roku", () => {
    expect(addDays("2026-12-28", 7)).toBe("2027-01-04");
  });
  it("isValidDate", () => {
    expect(isValidDate("2026-12-14")).toBe(true);
    expect(isValidDate("2026-02-30")).toBe(false);
    expect(isValidDate("14.12.2026")).toBe(false);
    expect(isValidDate(undefined)).toBe(false);
  });
  it("isValidTime", () => {
    expect(isValidTime("19:00")).toBe(true);
    expect(isValidTime("24:00")).toBe(true);
    expect(isValidTime("24:30")).toBe(false);
    expect(isValidTime("9:00")).toBe(false);
  });
});
