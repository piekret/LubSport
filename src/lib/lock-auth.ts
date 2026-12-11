// Kto może synchronizować zamek (POST /api/locks/:id/sync i …/sync/ack). Tylko serwer.
// Synchronizacja oddaje sekret obiektu, z którego da się policzyć każdy PIN, więc bez tego sprawdzenia
// każdy, kto zna id zamka (są publiczne w GET /api/facilities), mógłby otworzyć każdy obiekt.
//
// Dwie drogi:
//   1. Zamek (pinpad na iPadzie): nagłówek `Authorization: Bearer <klucz zamka>`.
//      Na serwerze trzymamy tylko skrót klucza: LOCK_KEY_HASH = sha256(klucz) w hex (`npm run lock:key`).
//   2. Symulator w przeglądarce (/lock/[id]): bez nagłówka, ciasteczko zalogowanego operatora MOSiR.
//      Dzięki temu klucz nie trafia do kodu strony.
import { createHash, timingSafeEqual } from "node:crypto";
import { ROLE } from "./roles";
import { currentAccount } from "./session";

/** Klucz zamków demo, używany tylko poza produkcją, gdy LOCK_KEY_HASH jest pusty (lokalny `npm run dev`). */
export const DEMO_LOCK_KEY = "lubsport-zamek-demo";

export const sha256Hex = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

/** Skrót klucza z .env. Poza produkcją bez .env: skrót klucza demo. W produkcji bez .env: null (zamki wyłączone). */
export function lockKeyHash(env: NodeJS.ProcessEnv = process.env): string | null {
  const fromEnv = env.LOCK_KEY_HASH?.trim().toLowerCase();
  if (fromEnv) return /^[0-9a-f]{64}$/.test(fromEnv) ? fromEnv : null;
  return env.NODE_ENV === "production" ? null : sha256Hex(DEMO_LOCK_KEY);
}

/** Porównanie skrótów w stałym czasie: czas odpowiedzi nie zdradza, ile znaków się zgadza. */
export function lockKeyMatches(key: string, hash: string | null): boolean {
  if (!hash || !key) return false;
  const a = Buffer.from(sha256Hex(key), "hex");
  const b = Buffer.from(hash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

const unauthorized = () => Response.json({ error: "Brak uprawnień do synchronizacji zamka" }, { status: 401 });

/** null, gdy wolno synchronizować; inaczej gotowa odpowiedź 401/503 (bez żadnych danych zamka). */
export async function authorizeLock(request: Request): Promise<Response | null> {
  const header = request.headers.get("authorization");
  if (header !== null) {
    const hash = lockKeyHash();
    if (!hash) return Response.json({ error: "Zamki nie są skonfigurowane na serwerze (LOCK_KEY_HASH)" }, { status: 503 });
    const m = /^Bearer\s+(.+)$/i.exec(header.trim());
    return m && lockKeyMatches(m[1].trim(), hash) ? null : unauthorized();
  }
  const account = await currentAccount(request);
  return account?.role === ROLE.OPERATOR ? null : unauthorized();
}
