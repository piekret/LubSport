import { describe, expect, it } from "vitest";
import { isOnline, mapStatus, toOverview } from "./operator";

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

describe("mapStatus", () => {
  const now = Date.parse("2026-12-11T18:00:00Z");
  const fresh = new Date(now - 2_000).toISOString();
  const lock = (id: string, battery = 100, lastSyncAt: string | null = fresh) => ({ id, name: id, battery, lastSyncAt, lastSeenAt: lastSyncAt });

  it("wszystkie zamki online i naładowane → ok", () => {
    expect(mapStatus({ locks: [lock("a"), lock("b")] }, [], now)).toBe("ok");
  });

  it("niska bateria → bateria", () => {
    expect(mapStatus({ locks: [lock("a", 15)] }, [], now)).toBe("bateria");
  });

  it("zamek bez synchronizacji ma pierwszeństwo przed baterią", () => {
    expect(mapStatus({ locks: [lock("a", 15), lock("b", 100, null)] }, [], now)).toBe("offline");
  });

  it("otwarty alert ma pierwszeństwo przed wszystkim", () => {
    expect(mapStatus({ locks: [lock("a", 15, null)] }, [{ lockId: "a" }], now)).toBe("alert");
  });

  it("alert innego obiektu nie zmienia stanu", () => {
    expect(mapStatus({ locks: [lock("a")] }, [{ lockId: "x" }], now)).toBe("ok");
  });
});

describe("isOnline", () => {
  const now = Date.parse("2026-12-15T14:00:10.000Z");
  it("liczy się kontakt z serwerem (lastSeenAt), nie potwierdzona synchronizacja", () => {
    expect(isOnline({ lastSeenAt: "2026-12-15T14:00:05.000Z" }, now)).toBe(true);
    expect(isOnline({ lastSeenAt: "2026-12-15T13:59:00.000Z" }, now)).toBe(false);
    expect(isOnline({ lastSeenAt: null }, now)).toBe(false);
  });
});
