import { describe, it, expect } from "vitest";
import { generatePin, verifyPin } from "./codes";

const base = { secret: "s3kret", facilityId: "orlik-husarska", series: [], revoked: [] as string[] };
const lessons = [{ weekday: 2, from: "08:00", to: "15:00" }]; // wtorek
const pin = generatePin("s3kret", "orlik-husarska", "2026-12-15", "19:00", "20:00", "jednorazowy"); // 15.12.2026 = wtorek

describe("codes", () => {
  it("PIN ma 6 cyfr i jest powtarzalny", () => {
    expect(pin).toMatch(/^\d{6}$/);
    expect(generatePin("s3kret", "orlik-husarska", "2026-12-15", "19:00", "20:00", "jednorazowy")).toBe(pin);
  });
  it("otwiera w trakcie rezerwacji", () => {
    expect(verifyPin({ ...base, pin, now: new Date(2026, 11, 15, 19, 10), schoolBlocks: lessons }).ok).toBe(true);
  });
  it("nie otwiera przed i po rezerwacji", () => {
    expect(verifyPin({ ...base, pin, now: new Date(2026, 11, 15, 18, 50), schoolBlocks: lessons }).ok).toBe(false);
    expect(verifyPin({ ...base, pin, now: new Date(2026, 11, 15, 20, 0), schoolBlocks: lessons }).ok).toBe(false);
  });
  it("nie otwiera innego obiektu", () => {
    expect(
      verifyPin({ ...base, facilityId: "sala-1", pin, now: new Date(2026, 11, 15, 19, 10), schoolBlocks: lessons }).ok,
    ).toBe(false);
  });
  it("bezpiecznik: kod na godziny lekcji jest odrzucony", () => {
    const bad = generatePin("s3kret", "orlik-husarska", "2026-12-15", "10:00", "11:00", "jednorazowy");
    const r = verifyPin({ ...base, pin: bad, now: new Date(2026, 11, 15, 10, 15), schoolBlocks: lessons });
    expect(r).toEqual({ ok: false, reason: "Trwają lekcje" });
  });
  it("otwiera, gdy 'teraz' wypada dokładnie na pełnym kwadransie", () => {
    expect(verifyPin({ ...base, pin, now: new Date(2026, 11, 15, 19, 0), schoolBlocks: lessons }).ok).toBe(true);
    expect(verifyPin({ ...base, pin, now: new Date(2026, 11, 15, 19, 45), schoolBlocks: lessons }).ok).toBe(true);
  });
  it("unieważniony kod nie działa", () => {
    expect(
      verifyPin({ ...base, revoked: [pin], pin, now: new Date(2026, 11, 15, 19, 10), schoolBlocks: lessons }).ok,
    ).toBe(false);
  });
});
