// Kształt danych API operatora (endpointy: osoba D, ekran /operator: osoba C).
// Jeśli zmieniasz odpowiedź endpointu, zmień też typ tutaj, wtedy TypeScript pokaże, co poprawić na ekranie.

/** GET /api/operator/overview zwraca tablicę obiektów (bez Facility.secret!). */
export interface OperatorOverview {
  facilities: OperatorFacility[];
}

/** Przyjmuje odpowiedź overview w postaci tablicy (API D) albo { facilities }; null, gdy kształt jest inny. */
export function toOverview(data: unknown): OperatorOverview | null {
  if (Array.isArray(data)) return { facilities: data as OperatorFacility[] };
  if (data && typeof data === "object" && Array.isArray((data as OperatorOverview).facilities)) {
    return data as OperatorOverview;
  }
  return null;
}

export interface OperatorFacility {
  id: string;
  name: string;
  type: string; // "orlik" | "sala" | "basen"
  school: string;
  locks: OperatorLock[];
  /** Rezerwacja OPLACONA trwająca teraz, albo null. */
  currentReservation: { userName: string; from: string; to: string } | null;
}

export interface OperatorLock {
  id: string;
  name: string;
  battery: number;
  lastSyncAt: string | null; // ISO
}

/** GET /api/operator/alerts: tylko nierozwiązane. */
export interface OperatorAlert {
  id: number;
  lockId: string;
  kind: string; // "ZGADYWANIE_KODU" | "NISKA_BATERIA"
  message: string;
  createdAt: string; // ISO
}

/** POST /api/operator/service-code {facilityId} i POST /api/operator/simulate-error {facilityId} */
export interface IssuedCode {
  pin: string;
  validUntil?: string; // "HH:MM" albo ISO
  date?: string; // "YYYY-MM-DD", przy simulate-error
  from?: string;
  to?: string;
}

/** Zamek uznajemy za online, jeśli synchronizował się w ostatnich 10 s (kłódka robi to co 3 s). */
export const ONLINE_WINDOW_MS = 10_000;

export function isOnline(lock: Pick<OperatorLock, "lastSyncAt">, nowMs = Date.now()): boolean {
  return lock.lastSyncAt !== null && nowMs - Date.parse(lock.lastSyncAt) < ONLINE_WINDOW_MS;
}

/** „HH:MM” niezależnie od tego, czy API zwróciło „HH:MM”, czy pełną datę ISO. */
export function toClock(value: string): string {
  if (/^\d{2}:\d{2}$/.test(value)) return value;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });
}

export function timeAgo(iso: string | null, nowMs = Date.now()): string {
  if (!iso) return "nigdy";
  const s = Math.max(0, Math.round((nowMs - Date.parse(iso)) / 1000));
  if (s < 60) return `${s} s temu`;
  if (s < 3600) return `${Math.floor(s / 60)} min temu`;
  if (s < 86400) return `${Math.floor(s / 3600)} h temu`;
  return `${Math.floor(s / 86400)} dni temu`;
}

/** Polska odmiana: plural(5, "obiekt", "obiekty", "obiektów") → "obiektów". */
export function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  const d = n % 10, dd = n % 100;
  return d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? few : many;
}
