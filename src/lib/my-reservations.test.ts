import { describe, expect, it } from "vitest";
import { groupMyReservations, hasEnded, toMyReservation, type MyReservationRow } from "./my-reservations";

const now = new Date(2026, 11, 15, 18, 30); // wtorek 15.12, 18:30

const row = (over: Partial<MyReservationRow>): MyReservationRow => ({
  id: 1,
  orderId: null,
  status: "OPLACONA",
  date: "2026-12-16",
  from: "18:00",
  to: "19:00",
  price: 80,
  pin: "123456",
  facility: { id: "orlik-husarska", name: "Orlik", locks: [{ id: "orlik-husarska-brama", name: "Brama" }] },
  ...over,
});

describe("toMyReservation", () => {
  it("pokazuje PIN tylko przy opłaconej rezerwacji", () => {
    expect(toMyReservation(row({ status: "OPLACONA" })).pin).toBe("123456");
    for (const status of ["ANULOWANA", "ZAKONCZONA", "OCZEKUJE", "WYGASLA"]) {
      expect(toMyReservation(row({ status })).pin).toBeNull();
    }
  });

  it("nie przepuszcza pól spoza kontraktu", () => {
    const withSecret = { ...row({}), facility: { ...row({}).facility, secret: "tajne" } } as MyReservationRow;
    expect(JSON.stringify(toMyReservation(withSecret))).not.toContain("tajne");
  });
});

describe("hasEnded", () => {
  it("porównuje koniec terminu z teraz", () => {
    expect(hasEnded({ date: "2026-12-14", from: "20:00", to: "21:00" }, now)).toBe(true);
    expect(hasEnded({ date: "2026-12-15", from: "17:00", to: "18:30" }, now)).toBe(true);
    expect(hasEnded({ date: "2026-12-15", from: "18:00", to: "19:00" }, now)).toBe(false);
    expect(hasEnded({ date: "2026-12-16", from: "06:00", to: "07:00" }, now)).toBe(false);
  });
});

describe("groupMyReservations", () => {
  it("dzieli na nadchodzące, odwołane i minione, a wygasłe pomija", () => {
    const g = groupMyReservations(
      [
        row({ id: 1, status: "OPLACONA", date: "2026-12-17" }),
        row({ id: 2, status: "OCZEKUJE", date: "2026-12-16" }),
        row({ id: 3, status: "ANULOWANA", date: "2026-12-19" }),
        row({ id: 4, status: "ZAKONCZONA", date: "2026-12-10" }),
        row({ id: 5, status: "WYGASLA", date: "2026-12-18" }),
        row({ id: 6, status: "ANULOWANA", date: "2026-12-12" }),
        row({ id: 7, status: "ZAKONCZONA", date: "2026-12-14" }),
      ],
      now,
    );
    expect(g.upcoming.map((r) => r.id)).toEqual([2, 1]);
    expect(g.cancelled.map((r) => r.id)).toEqual([3]);
    expect(g.past.map((r) => r.id)).toEqual([7, 6, 4]);
  });

  it("trwająca rezerwacja jest nadchodząca, a opłacona po końcu już minęła", () => {
    const g = groupMyReservations(
      [
        row({ id: 1, date: "2026-12-15", from: "18:00", to: "19:00" }),
        row({ id: 2, date: "2026-12-15", from: "17:00", to: "18:00" }),
      ],
      now,
    );
    expect(g.upcoming.map((r) => r.id)).toEqual([1]);
    expect(g.past.map((r) => r.id)).toEqual([2]);
  });

  it("odwołana przez mieszkańca trafia do historii, a przez szkołę do „Odwołane przez szkołę”", () => {
    const g = groupMyReservations(
      [
        { ...row({ id: 1, status: "ANULOWANA", date: "2026-12-19" }), cancelledBy: "MIESZKANIEC" },
        { ...row({ id: 2, status: "ANULOWANA", date: "2026-12-19" }), cancelledBy: "SZKOLA" },
        { ...row({ id: 3, status: "ANULOWANA", date: "2026-12-20" }), cancelledBy: null },
      ],
      now,
    );
    expect(g.cancelled.map((r) => r.id)).toEqual([2, 3]);
    expect(g.past.map((r) => r.id)).toEqual([1]);
  });

  it("odwołana dziś, ale przed końcem, nadal pozwala wybrać inny termin", () => {
    const g = groupMyReservations([row({ id: 1, status: "ANULOWANA", date: "2026-12-15", from: "18:00", to: "20:00" })], now);
    expect(g.cancelled.map((r) => r.id)).toEqual([1]);
  });
});
