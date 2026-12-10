// Konta z aplikacji mobilnej: walidacja i kod z maila (bez bazy, bez Node). Właściciel: C.
// Importy względne, bo Vitest nie rozwiązuje aliasu `@/`.

export const CODE_TTL_MS = 15 * 60_000; // kod z maila ważny 15 min
export const MAX_CODE_ATTEMPTS = 5; // potem trzeba wysłać nowy kod
export const MIN_PASSWORD = 8;

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return null;
  return email;
}

/** Komunikat błędu albo null, gdy hasło jest w porządku. */
export function passwordProblem(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length < MIN_PASSWORD) return `Hasło musi mieć co najmniej ${MIN_PASSWORD} znaków`;
  if (raw.length > 200) return "Hasło jest za długie";
  return null;
}

/** 6 cyfr z losowych bajtów (crypto.getRandomValues działa w Node i w przeglądarce). */
export function newVerifyCode(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(buf[0] % 1_000_000).padStart(6, "0");
}

export type CodeCheck = "ok" | "expired" | "too_many" | "wrong" | "none";

/** Czy wpisany kod pasuje: porównujemy skróty, sprawdzamy ważność i liczbę prób. */
export function checkCode(
  account: { codeHash: string | null; codeExpiresAt: Date | null; codeAttempts: number },
  enteredHash: string,
  now: Date,
): CodeCheck {
  if (!account.codeHash || !account.codeExpiresAt) return "none";
  if (account.codeAttempts >= MAX_CODE_ATTEMPTS) return "too_many";
  if (account.codeExpiresAt <= now) return "expired";
  return account.codeHash === enteredHash ? "ok" : "wrong";
}

export const CODE_MESSAGES: Record<Exclude<CodeCheck, "ok">, string> = {
  none: "Najpierw załóż konto",
  too_many: "Za dużo prób. Wyślij nowy kod",
  expired: "Kod wygasł. Wyślij nowy kod",
  wrong: "Nieprawidłowy kod",
};
