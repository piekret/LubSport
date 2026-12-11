// Klient API serwera Next.js (ten sam backend co strona www).
import Constants from "expo-constants";
import { Platform } from "react-native";

/**
 * Adres serwera: EXPO_PUBLIC_API_URL, a bez niego komputer, z którego Expo serwuje aplikację, port 3000.
 * Emulator Androida widzi komputer pod 10.0.2.2, symulator iOS pod localhost.
 */
function resolveBase(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  const host = Constants.expoConfig?.hostUri?.split(":")[0];
  const local = !host || host === "localhost" || host === "127.0.0.1";
  if (local) return Platform.OS === "android" ? "http://10.0.2.2:3000" : "http://localhost:3000";
  return `http://${host}:3000`;
}

export const API_BASE = resolveBase();

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

let authToken: string | null = null;
export const setAuthToken = (t: string | null) => {
  authToken = t;
};

export async function api<T>(
  path: string,
  init: { method?: string; body?: unknown; timeoutMs?: number; headers?: Record<string, string> } = {},
): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), init.timeoutMs ?? 8000);
  let res: Response;
  try {
    res = await fetch(API_BASE + path, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: {
        ...(init.body ? { "content-type": "application/json" } : {}),
        ...(authToken ? { authorization: `Bearer ${authToken}` } : {}),
        ...init.headers,
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: ctrl.signal,
    });
  } catch {
    throw new ApiError("Brak połączenia z serwerem", 0);
  } finally {
    clearTimeout(timer);
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new ApiError(typeof data.error === "string" ? data.error : `Błąd serwera (${res.status})`, res.status, data);
  return data as T;
}

// ——— kształty odpowiedzi (kontrakt z docs/KROK_PO_KROKU.md) ———
export interface Facility {
  id: string;
  name: string;
  type: string;
  school: string;
  pricePerHour: number;
  district: string | null;
  lat: number | null;
  lng: number | null;
  locks: { id: string; name: string }[];
}

export type { Slot, SlotState } from "@shared/slots";

export interface OrderItem {
  id: number;
  date: string;
  from: string;
  to: string;
  price: number;
  status: string;
  pin: string | null;
}
export interface Order {
  id: string;
  status: "OCZEKUJE" | "OPLACONA" | "WYGASLA" | "ANULOWANA";
  expiresAt: string;
  userName: string;
  total: number;
  facility: { id: string; name: string; type: string; school: string; locks: { id: string; name: string }[] };
  items: OrderItem[];
}

export interface MyReservation {
  id: number;
  orderId: string | null;
  facility: { id: string; name: string; type: string; district: string | null };
  date: string;
  from: string;
  to: string;
  price: number;
  status: string;
  expiresAt: string;
  pin: string | null;
  /** zł zwrócone przy odwołaniu (szkoła: całość, mieszkaniec: wg src/lib/refund.ts) */
  refund: number | null;
  cancelledAt: string | null;
  /** SZKOLA | MIESZKANIEC; pusty przy starszych odwołaniach szkoły */
  cancelledBy: string | null;
}

export interface Account {
  id: number;
  email: string;
  /** MIESZKANIEC | DYREKTOR | OPERATOR | TRENER (src/lib/roles.ts) */
  role?: string;
  clubName?: string | null;
}
