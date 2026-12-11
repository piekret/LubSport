// Limity prób w pamięci procesu (zwykła Map, bez Redisa): logowanie, rejestracja, zamówienia. Właściciel: A.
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
  /** Czyści wszystkie klucze (testy). */
  clear(): void;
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
    clear() {
      attempts.clear();
    },
  };
}

// Liczniki na proces. W `next dev` moduły przeładowują się po zmianie pliku, więc trzymamy je w globalThis.
const MIN10 = 10 * 60_000;
const g = globalThis as unknown as { limiters?: Record<string, RateLimiter> };
const limiters = (g.limiters ??= {});
const limiter = (name: string, limit: number, windowMs: number) => (limiters[name] ??= createRateLimiter(limit, windowMs));

/** Rejestracja: najwyżej 5 maili na adres (każda wysyła kod). */
export const authLimiter = limiter("auth", AUTH_LIMIT, AUTH_WINDOW_MS);
/** Rejestracja z jednego IP: najwyżej 10 w 10 min (zakładanie kont hurtem). */
export const registerIpLimiter = limiter("register-ip", 10, MIN10);
/** Zamówienia, płatność i porzucenie: najwyżej 10 żądań z jednego IP w 10 min (osobno dla każdej trasy). */
export const ordersIpLimiter = limiter("orders-ip", 10, MIN10);

// Logowanie (aplikacja i strona): liczą się tylko nieudane próby.
//   IP + adres: 5 w 10 min, czyli zgadywanie hasła do jednego konta z jednego miejsca.
//   sam adres: 30 w 10 min, łagodniej, żeby atakujący z innego IP nie zablokował właściciela konta na długo.
//   samo IP: 20 w 10 min, czyli sprawdzanie wielu kont z jednego miejsca.
const loginIpEmail = limiter("login-ip-email", 5, MIN10);
const loginEmail = limiter("login-email", 30, MIN10);
const loginIp = limiter("login-ip", 20, MIN10);

export const loginLimit = {
  check(ip: string, email: string, now = Date.now()): LimitResult {
    for (const [l, key] of [[loginIpEmail, `${ip}|${email}`], [loginEmail, email], [loginIp, ip]] as const) {
      const r = l.check(key, now);
      if (!r.ok) return r;
    }
    return { ok: true };
  },
  fail(ip: string, email: string, now = Date.now()) {
    loginIpEmail.hit(`${ip}|${email}`, now);
    loginEmail.hit(email, now);
    loginIp.hit(ip, now);
  },
};

/** Tylko dla testów: czyści wszystkie liczniki. */
export function resetRateLimits() {
  for (const l of Object.values(limiters)) l.clear();
}

/**
 * Adres klienta. Nagłówkom X-Real-IP / X-Forwarded-For ufamy tylko przy TRUST_PROXY=1 (aplikacja za nginx,
 * który je nadpisuje). Bez tego każdy mógłby wpisać sobie dowolne IP i obejść limit, więc wszyscy dzielą
 * jeden wspólny licznik: ostrożniej, ale bezpiecznie.
 */
export function clientIp(request: Request, env: NodeJS.ProcessEnv = process.env): string {
  if (env.TRUST_PROXY !== "1") return "wspolny";
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const first = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return first || "nieznany";
}

/** Odpowiedź 429 z polskim komunikatem i nagłówkiem Retry-After. */
export function tooManyAttempts(retryAfterSec: number): Response {
  const minutes = Math.ceil(retryAfterSec / 60);
  return Response.json(
    { error: `Za dużo prób. Spróbuj ponownie za ${minutes} min.` },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
  );
}
