// Limit prób w pamięci procesu (zwykła Map, bez Redisa): rejestracja i logowanie. Właściciel: A.
// Chroni przed zgadywaniem haseł i przed wysyłaniem maili w kółko (Resend jest płatny i ma limity).
// Wystarcza na jeden serwer (demo, mały VPS). Restart serwera zeruje liczniki.

export const AUTH_LIMIT = 5;
export const AUTH_WINDOW_MS = 10 * 60_000;

export type LimitResult = { ok: true } | { ok: false; retryAfterSec: number };

export interface RateLimiter {
  /** Czy można spróbować jeszcze raz (nie liczy próby). */
  check(key: string, now?: number): LimitResult;
  /** Zapisuje próbę. */
  hit(key: string, now?: number): void;
  /** Sprawdza i od razu zapisuje próbę. */
  take(key: string, now?: number): LimitResult;
  reset(key: string): void;
}

/** Okno przesuwne: najwyżej `limit` prób w ostatnich `windowMs` na klucz. */
export function createRateLimiter(limit: number, windowMs: number): RateLimiter {
  const attempts = new Map<string, number[]>();

  const recent = (key: string, now: number) => {
    const list = (attempts.get(key) ?? []).filter((t) => now - t < windowMs);
    if (list.length) attempts.set(key, list);
    else attempts.delete(key); // sprzątanie: mapa nie rośnie bez końca
    return list;
  };

  const check = (key: string, now = Date.now()): LimitResult => {
    const list = recent(key, now);
    if (list.length < limit) return { ok: true };
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((list[0] + windowMs - now) / 1000)) };
  };

  const hit = (key: string, now = Date.now()) => {
    attempts.set(key, [...recent(key, now), now]);
  };

  return {
    check,
    hit,
    take(key, now = Date.now()) {
      const r = check(key, now);
      if (r.ok) hit(key, now);
      return r;
    },
    reset(key) {
      attempts.delete(key);
    },
  };
}

// Jeden licznik na proces. W `next dev` moduły przeładowują się po zmianie pliku, więc trzymamy go w globalThis.
const g = globalThis as unknown as { authLimiter?: RateLimiter };
export const authLimiter = (g.authLimiter ??= createRateLimiter(AUTH_LIMIT, AUTH_WINDOW_MS));

/** Odpowiedź 429 z polskim komunikatem i nagłówkiem Retry-After. */
export function tooManyAttempts(retryAfterSec: number): Response {
  const minutes = Math.ceil(retryAfterSec / 60);
  return Response.json(
    { error: `Za dużo prób. Spróbuj ponownie za ${minutes} min.` },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
  );
}
