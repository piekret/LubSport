import { describe, expect, it } from "vitest";
import { nextFree, whenLabel } from "./resident";
import type { Slot } from "./slots";

const s = (date: string, from: string, state: Slot["state"]): Slot => ({
  date,
  from,
  to: `${String(Number(from.slice(0, 2)) + 1).padStart(2, "0")}:00`,
  state,
});
const now = new Date(2026, 11, 10, 16, 25); // czwartek

describe("resident", () => {
  it("pomija godziny, które już się zaczęły, i zajęte", () => {
    const slots = [
      s("2026-12-10", "16:00", "wolny"),
      s("2026-12-10", "17:00", "zajety"),
      s("2026-12-10", "18:00", "wolny"),
    ];
    expect(nextFree(slots, now)?.from).toBe("18:00");
  });

  it("szuka w kolejnych dniach, a bez wolnych zwraca null", () => {
    expect(
      nextFree(
        [s("2026-12-12", "09:00", "wolny"), s("2026-12-11", "15:00", "wolny")],
        now,
      )?.date,
    ).toBe("2026-12-11");
    expect(nextFree([s("2026-12-11", "08:00", "szkola")], now)).toBeNull();
  });

  it("opisuje termin po ludzku", () => {
    expect(whenLabel({ date: "2026-12-10", from: "18:00" }, now)).toBe(
      "dziś, 18:00",
    );
    expect(whenLabel({ date: "2026-12-11", from: "15:00" }, now)).toBe(
      "jutro, 15:00",
    );
    expect(whenLabel({ date: "2026-12-12", from: "09:00" }, now)).toBe(
      "sobota 12.12, 09:00",
    );
  });
});
