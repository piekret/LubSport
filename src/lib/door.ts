// Sprawdzenie kodu przy drzwiach z panelu operatora (bez UI i bez bazy). Właściciel: C.
// Ta sama weryfikacja co w kłódce (verifyPin), plus to, czego kłódka nie wie, a serwer tak:
// czyja to rezerwacja i na kiedy jest kod, gdy wpisano go o złej porze.
// Importy względne, bo Vitest nie rozwiązuje aliasu `@/`.
import {
  findPinWindow,
  toHHMM,
  toMin,
  verifyPin,
  type SeriesCode,
  type TimeBlock,
} from "./codes";

export interface DoorConfig {
  secret: string;
  facilityId: string;
  schoolBlocks: TimeBlock[];
  series: SeriesCode[];
  revoked: string[];
}

export interface KnownReservation {
  userName: string;
  date: string;
  from: string;
  to: string;
  status: string;
}

export interface Slot {
  date: string;
  from: string;
  to: string;
}

export type DoorResult =
  | {
      ok: true;
      kind: "jednorazowy" | "serwis" | "cykliczny";
      window: string;
      reservation: KnownReservation | null;
    }
  | {
      ok: false;
      reason: string;
      reservation: KnownReservation | null;
      /** Termin, w którym kod zadziała, i czas do sprawdzenia („YYYY-MM-DDTHH:MM”, 5 min po początku). */
      validAt: (Slot & { at: string }) | null;
    };

const atStart = (s: Slot) => `${s.date}T${toHHMM(toMin(s.from) + 5)}`;

export function checkDoor(p: {
  config: DoorConfig;
  pin: string;
  at: Date;
  reservation: KnownReservation | null;
}): DoorResult {
  const r = verifyPin({ ...p.config, pin: p.pin, now: p.at });
  if (r.ok)
    return {
      ok: true,
      kind: r.type,
      window: r.window,
      reservation: p.reservation,
    };

  // Kod prawdziwy, ale nie na teraz: powiedz operatorowi, na kiedy jest.
  let validAt: (Slot & { at: string }) | null = null;
  if (r.reason === "Kod nieważny") {
    const res = p.reservation;
    const slot: Slot | null =
      res && res.status !== "ANULOWANA" && res.status !== "WYGASLA"
        ? res
        : findPinWindow({
            secret: p.config.secret,
            facilityId: p.config.facilityId,
            pin: p.pin,
            around: p.at,
          });
    if (slot)
      validAt = {
        date: slot.date,
        from: slot.from,
        to: slot.to,
        at: atStart(slot),
      };
  }
  return { ok: false, reason: r.reason, reservation: p.reservation, validAt };
}
