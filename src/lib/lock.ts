// Logika kłódki (symulatora) bez UI. Właściciel: C.
// Działa w przeglądarce i w Node (testy), więc bez importów serwerowych.
// Stan kłódki trzyma symulator w localStorage (docs/KROK_PO_KROKU.md, Załącznik B).
import { verifyPin, type CodeType, type SeriesCode, type TimeBlock } from "./codes";

export const LOCK_EVENT_TYPES = ["OTWARCIE", "ODMOWA", "BLOKADA", "BATERIA"] as const;
export type LockEventType = (typeof LOCK_EVENT_TYPES)[number];

export interface LockEvent {
  id: string;
  type: LockEventType;
  detail: string;
  at: string; // ISO, czas zegara demo kłódki
}

/** Odpowiedź POST /api/locks/:id/sync (kontrakt z tabeli 1.3 + nazwy do wyświetlacza). */
export interface SyncResponse {
  facilityId: string;
  facilityName: string;
  lockName: string;
  secret: string;
  battery: number;
  schoolBlocks: TimeBlock[];
  series: SeriesCode[];
  revoked: string[];
  /** ISO: kiedy serwer odczytał te dane z bazy. Zamek odsyła go w POST /api/locks/:id/sync/ack po zapisaniu. */
  issuedAt: string;
}

/** Ciało POST /api/locks/:id/sync. `battery: null` = kłódka jeszcze nie zna stanu baterii. */
export interface SyncRequest {
  events: LockEvent[];
  battery: number | null;
}

export type LockConfig = Omit<SyncResponse, "battery" | "issuedAt">;

export interface LockState {
  lockId: string;
  config: LockConfig | null; // null = kłódka jeszcze nigdy nie zsynchronizowana („niezamontowana”)
  online: boolean; // przełącznik „Zasięg”
  battery: number | null; // null = przy pierwszej synchronizacji bierzemy wartość z serwera
  clockOffsetMs: number; // zegar demo: teraz = Date.now() + offset
  failCount: number; // błędne PIN-y z rzędu
  lockedUntil: number | null; // ms (czas zegara demo), blokada klawiatury
  queue: LockEvent[]; // zdarzenia czekające na wysłanie
  history: LockEvent[]; // ostatnie zdarzenia do podglądu na ekranie (również wysłane)
  lastSyncAt: number | null; // ms, czas rzeczywisty
  seq: number; // licznik do id zdarzeń
  /** issuedAt z ostatniego zapisanego sync, którego serwer jeszcze nie potwierdził (POST …/sync/ack). */
  ackPending: string | null;
}

export const MAX_FAILS = 5;
export const LOCKOUT_MS = 5 * 60_000;
const MAX_QUEUE = 200;
const MAX_HISTORY = 20;

export function initialLockState(lockId: string): LockState {
  return {
    lockId,
    config: null,
    online: true,
    battery: null,
    clockOffsetMs: 0,
    failCount: 0,
    lockedUntil: null,
    queue: [],
    history: [],
    lastSyncAt: null,
    seq: 0,
    ackPending: null,
  };
}

export function lockNow(state: Pick<LockState, "clockOffsetMs">, realNowMs = Date.now()): Date {
  return new Date(realNowMs + state.clockOffsetMs);
}

function addEvent(state: LockState, type: LockEventType, detail: string, now: Date): LockState {
  const event: LockEvent = { id: `${state.lockId}-${now.getTime()}-${state.seq}`, type, detail, at: now.toISOString() };
  return {
    ...state,
    seq: state.seq + 1,
    queue: [...state.queue, event].slice(-MAX_QUEUE),
    history: [event, ...state.history].slice(0, MAX_HISTORY),
  };
}

const TYPE_LABEL: Record<CodeType | "cykliczny", string> = {
  jednorazowy: "Rezerwacja",
  serwis: "Kod serwisowy",
  cykliczny: "Kod klubu",
};

export type TryResult = { ok: true; message: string; detail: string } | { ok: false; message: string };

/** Wpisano PIN i wciśnięto OK. Zwraca nowy stan i to, co pokazać na wyświetlaczu. */
export function tryPin(state: LockState, pin: string, now: Date): { state: LockState; result: TryResult } {
  if (state.lockedUntil !== null && now.getTime() < state.lockedUntil) {
    const message = "Zablokowano na 5 min";
    return { state: addEvent(state, "ODMOWA", "Klawiatura zablokowana", now), result: { ok: false, message } };
  }
  // Blokada minęła: czyścimy ją.
  if (state.lockedUntil !== null) state = { ...state, lockedUntil: null };

  if (!state.config) {
    return { state, result: { ok: false, message: "Kłódka nieskonfigurowana" } };
  }

  const r = verifyPin({ ...state.config, pin, now });

  if (r.ok) {
    const detail = `${TYPE_LABEL[r.type]} ${r.window}`;
    const next = addEvent({ ...state, failCount: 0 }, "OTWARCIE", detail, now);
    return { state: next, result: { ok: true, message: "Otwarte", detail } };
  }

  let next = addEvent(state, "ODMOWA", r.reason, now);
  // Do blokady liczymy tylko kody, których system w ogóle nie zna (zgadywanie).
  // Poprawny kod użyty o złej porze („Trwają lekcje”, „Poza godzinami klubu”) to nie atak.
  if (r.reason === "Kod nieważny") {
    const failCount = next.failCount + 1;
    next = { ...next, failCount };
    if (failCount >= MAX_FAILS) {
      next = addEvent(
        { ...next, failCount: 0, lockedUntil: now.getTime() + LOCKOUT_MS },
        "BLOKADA",
        `${MAX_FAILS} błędnych prób, blokada klawiatury na 5 min`,
        now,
      );
      return { state: next, result: { ok: false, message: "Zablokowano na 5 min" } };
    }
  }
  return { state: next, result: { ok: false, message: r.reason } };
}

/** Zmiana baterii suwakiem. Kolejne ruchy suwaka przed wysłaniem nadpisują jedno zdarzenie. */
export function setBattery(state: LockState, battery: number, now: Date): LockState {
  const value = Math.max(0, Math.min(100, Math.round(battery)));
  const last = state.queue[state.queue.length - 1];
  const base =
    last?.type === "BATERIA"
      ? {
          ...state,
          queue: state.queue.slice(0, -1),
          history: state.history[0]?.id === last.id ? state.history.slice(1) : state.history,
        }
      : state;
  return addEvent({ ...base, battery: value }, "BATERIA", `Bateria ${value}%`, now);
}

/**
 * Wynik udanej synchronizacji: nowa konfiguracja, wysłane zdarzenia znikają z kolejki.
 * Po zapisaniu tego stanu zamek wysyła `ackPending` do POST /api/locks/:id/sync/ack.
 */
export function applySync(state: LockState, res: SyncResponse, sentIds: string[], realNowMs = Date.now()): LockState {
  const sent = new Set(sentIds);
  const { battery, issuedAt, ...config } = res;
  return {
    ...state,
    config,
    battery: state.battery ?? battery,
    queue: state.queue.filter((e) => !sent.has(e.id)),
    lastSyncAt: realNowMs,
    ackPending: issuedAt ?? null,
  };
}

/** Serwer potwierdził zapis danych z `issuedAt`. Nowszy, jeszcze niepotwierdzony sync zostaje w `ackPending`. */
export function confirmAck(state: LockState, issuedAt: string): LockState {
  return state.ackPending === issuedAt ? { ...state, ackPending: null } : state;
}

/** Najwięcej zdarzeń w jednym sync. Kłódka bez zasięgu przez tydzień ma ich kilkadziesiąt. */
export const MAX_SYNC_EVENTS = 500;

/**
 * Walidacja ciała żądania sync po stronie serwera. Zwraca null, gdy dane są niepoprawne,
 * i "za-duzo", gdy zdarzeń jest więcej niż MAX_SYNC_EVENTS (trasa odpowiada wtedy 413).
 */
export function parseSyncRequest(body: unknown): SyncRequest | null | "za-duzo" {
  if (typeof body !== "object" || body === null) return null;
  const { events, battery } = body as Record<string, unknown>;
  if (!Array.isArray(events)) return null;
  if (events.length > MAX_SYNC_EVENTS) return "za-duzo";
  if (battery !== null && battery !== undefined && (typeof battery !== "number" || !Number.isFinite(battery))) return null;

  const parsed: LockEvent[] = [];
  for (const e of events) {
    if (typeof e !== "object" || e === null) return null;
    const { id, type, detail, at } = e as Record<string, unknown>;
    if (!LOCK_EVENT_TYPES.includes(type as LockEventType)) return null;
    if (typeof detail !== "string" || typeof at !== "string" || Number.isNaN(Date.parse(at))) return null;
    parsed.push({ id: typeof id === "string" ? id : "", type: type as LockEventType, detail: detail.slice(0, 200), at });
  }
  return {
    events: parsed,
    battery: typeof battery === "number" ? Math.max(0, Math.min(100, Math.round(battery))) : null,
  };
}
