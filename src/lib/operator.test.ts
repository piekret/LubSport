import { describe, expect, it } from "vitest";
import { toOverview } from "./operator";

const facility = { id: "orlik-2", name: "Orlik 2", type: "orlik", school: "SP C", locks: [], currentReservation: null };

describe("toOverview", () => {
  it("przyjmuje tablicę obiektów (format API operatora)", () => {
    expect(toOverview([facility])).toEqual({ facilities: [facility] });
  });

  it("przyjmuje obiekt { facilities }", () => {
    expect(toOverview({ facilities: [facility] })).toEqual({ facilities: [facility] });
  });

  it("odrzuca inny kształt", () => {
    expect(toOverview({ error: "x" })).toBeNull();
    expect(toOverview(null)).toBeNull();
  });
});
