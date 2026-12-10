import { describe, expect, it } from "vitest";
import { generatePin } from "./codes";
import { checkDoor, type DoorConfig, type KnownReservation } from "./door";

const config: DoorConfig = {
  secret: "s3kret",
  facilityId: "orlik-2",
  schoolBlocks: [{ weekday: 2, from: "08:00", to: "15:00" }], // wtorek lekcje
  series: [],
  revoked: [],
};
const pin = generatePin(
  config.secret,
  "orlik-2",
  "2026-12-15",
  "17:00",
  "19:00",
  "jednorazowy",
);
const anna: KnownReservation = {
  userName: "Anna",
  date: "2026-12-15",
  from: "17:00",
  to: "19:00",
  status: "OPLACONA",
};

describe("checkDoor", () => {
  it("otwiera w czasie rezerwacji i mówi, czyja to rezerwacja", () => {
    const r = checkDoor({
      config,
      pin,
      at: new Date(2026, 11, 15, 17, 30),
      reservation: anna,
    });
    expect(r).toEqual({
      ok: true,
      kind: "jednorazowy",
      window: "17:00–19:00",
      reservation: anna,
    });
  });

  it("o złej porze odmawia i podaje, kiedy kod zadziała", () => {
    const r = checkDoor({
      config,
      pin,
      at: new Date(2026, 11, 10, 16, 25),
      reservation: anna,
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reason).toBe("Kod nieważny");
    expect(r.validAt).toEqual({
      date: "2026-12-15",
      from: "17:00",
      to: "19:00",
      at: "2026-12-15T17:05",
    });
  });

  it("znajduje termin także bez rezerwacji w bazie (np. kod serwisowy z innego dnia)", () => {
    const r = checkDoor({
      config,
      pin,
      at: new Date(2026, 11, 14, 12, 0),
      reservation: null,
    });
    expect(!r.ok && r.validAt?.from).toBe("17:00");
  });

  it("odwołanej rezerwacji nie otwiera", () => {
    const r = checkDoor({
      config: { ...config, revoked: [pin] },
      pin,
      at: new Date(2026, 11, 15, 17, 30),
      reservation: { ...anna, status: "ANULOWANA" },
    });
    expect(r).toMatchObject({
      ok: false,
      reason: "Kod unieważniony",
      validAt: null,
    });
  });
});
