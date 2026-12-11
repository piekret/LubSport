import { describe, expect, it } from "vitest";
import { generatePin } from "./codes";
import {
  LOCKOUT_MS,
  MAX_SYNC_EVENTS,
  applySync,
  confirmAck,
  initialLockState,
  parseSyncRequest,
  setBattery,
  tryPin,
  type LockState,
  type SyncResponse,
} from "./lock";

const SECRET = "s3kret";
// 15.12.2026 to wtorek; lekcje we wtorek 8–15.
const sync: SyncResponse = {
  facilityId: "orlik-husarska",
  facilityName: "Orlik przy Husarskiej",
  lockName: "Brama",
  secret: SECRET,
  battery: 35,
  schoolBlocks: [{ weekday: 2, from: "08:00", to: "15:00" }],
  series: [],
  revoked: [],
  issuedAt: "2026-12-15T13:55:00.000Z",
};
const configured = (): LockState => applySync(initialLockState("orlik-husarska-brama"), sync, [], 0);
const pin = generatePin(SECRET, "orlik-husarska", "2026-12-15", "19:00", "20:00", "jednorazowy");
const at = (h: number, m: number) => new Date(2026, 11, 15, h, m);

describe("lock", () => {
  it("bez synchronizacji nie otwiera", () => {
    const { result } = tryPin(initialLockState("x"), pin, at(19, 10));
    expect(result).toEqual({ ok: false, message: "Kłódka nieskonfigurowana" });
  });

  it("pierwsza synchronizacja ustawia konfigurację i baterię z serwera", () => {
    const s = configured();
    expect(s.config?.facilityId).toBe("orlik-husarska");
    expect(s.config).not.toHaveProperty("battery");
    expect(s.battery).toBe(35);
  });

  it("poprawny PIN otwiera i zapisuje zdarzenie OTWARCIE", () => {
    const { state, result } = tryPin(configured(), pin, at(19, 10));
    expect(result.ok).toBe(true);
    expect(state.queue.map((e) => e.type)).toEqual(["OTWARCIE"]);
    expect(state.queue[0].detail).toBe("Rezerwacja 19:00–20:00");
  });

  it("5 nieznanych kodów blokuje klawiaturę na 5 min", () => {
    let s = configured();
    for (let i = 0; i < 4; i++) {
      const r = tryPin(s, "000000", at(19, 10));
      expect(r.result.ok).toBe(false);
      s = r.state;
    }
    const fifth = tryPin(s, "000000", at(19, 10));
    expect(fifth.result).toEqual({ ok: false, message: "Zablokowano na 5 min" });
    expect(fifth.state.queue.filter((e) => e.type === "BLOKADA")).toHaveLength(1);

    // W czasie blokady nawet dobry PIN nie działa…
    const blocked = tryPin(fifth.state, pin, at(19, 12));
    expect(blocked.result.ok).toBe(false);
    // …a po 5 minutach działa.
    const later = new Date(at(19, 10).getTime() + LOCKOUT_MS);
    expect(tryPin(blocked.state, pin, later).result.ok).toBe(true);
  });

  it("kod odrzucony przez bezpiecznik dyrektora nie zbliża do blokady", () => {
    const duringLessons = generatePin(SECRET, "orlik-husarska", "2026-12-15", "10:00", "11:00", "jednorazowy");
    let s = configured();
    for (let i = 0; i < 6; i++) {
      const r = tryPin(s, duringLessons, at(10, 15));
      expect(r.result).toEqual({ ok: false, message: "Trwają lekcje" });
      s = r.state;
    }
    expect(s.failCount).toBe(0);
    expect(s.lockedUntil).toBeNull();
  });

  it("suwak baterii nadpisuje niewysłane zdarzenie baterii", () => {
    let s = setBattery(configured(), 30, at(19, 0));
    s = setBattery(s, 18, at(19, 0));
    expect(s.battery).toBe(18);
    expect(s.queue).toHaveLength(1);
    expect(s.queue[0].detail).toBe("Bateria 18%");
    expect(s.history).toHaveLength(1);
  });

  it("synchronizacja usuwa z kolejki tylko wysłane zdarzenia", () => {
    let s = tryPin(configured(), pin, at(19, 10)).state;
    const sentIds = s.queue.map((e) => e.id);
    s = tryPin(s, "111111", at(19, 11)).state; // powstało w trakcie wysyłania
    s = applySync(s, sync, sentIds);
    expect(s.queue.map((e) => e.type)).toEqual(["ODMOWA"]);
    expect(s.battery).toBe(35);
  });

  it("po sync czeka na potwierdzenie issuedAt; issuedAt nie trafia do konfiguracji", () => {
    const s = configured();
    expect(s.ackPending).toBe(sync.issuedAt);
    expect(s.config).not.toHaveProperty("issuedAt");
    expect(confirmAck(s, sync.issuedAt).ackPending).toBeNull();
  });

  it("potwierdzenie starszego sync nie kasuje nowszego oczekującego", () => {
    const newer = applySync(configured(), { ...sync, issuedAt: "2026-12-15T13:58:00.000Z" }, []);
    expect(confirmAck(newer, sync.issuedAt).ackPending).toBe("2026-12-15T13:58:00.000Z");
  });

  it("parseSyncRequest odrzuca błędne dane", () => {
    expect(parseSyncRequest(null)).toBeNull();
    expect(parseSyncRequest({ events: "x", battery: 10 })).toBeNull();
    expect(parseSyncRequest({ events: [{ type: "HACK", detail: "", at: "2026-12-15T10:00:00Z" }], battery: 10 })).toBeNull();
    expect(parseSyncRequest({ events: [], battery: 150 })).toEqual({ events: [], battery: 100 });
    expect(parseSyncRequest({ events: [], battery: null })).toEqual({ events: [], battery: null });
    const ev = { id: "e", type: "OTWARCIE", detail: "", at: "2026-12-15T10:00:00Z" };
    expect(parseSyncRequest({ events: Array(MAX_SYNC_EVENTS).fill(ev), battery: 10 })).not.toBe("za-duzo");
    expect(parseSyncRequest({ events: Array(MAX_SYNC_EVENTS + 1).fill(ev), battery: 10 })).toBe("za-duzo");
  });
});
