// Konto mieszkańca na stronie: pomocnicze funkcje ekranów /konto/*. Bez Node, działa w przeglądarce. Właściciel: B.
import { normalizeEmail } from "./account";

// ——— Hasło między rejestracją a kodem z maila ———
// Po wpisaniu kodu logujemy mieszkańca hasłem (Auth.js), więc musimy je pamiętać przez chwilę.
// Trzymamy je tylko w pamięci karty (zmienna modułu): przeżywa przejście między stronami w aplikacji,
// ale nie odświeżenie strony i nigdy nie trafia do localStorage ani do adresu.
let pending: { email: string; password: string } | null = null;

export function rememberPassword(email: string, password: string): void {
  const e = normalizeEmail(email);
  pending = e ? { email: e, password } : null;
}

/** Hasło zapamiętane dla tego adresu albo null (np. po odświeżeniu strony). */
export function pendingPassword(email: string): string | null {
  const e = normalizeEmail(email);
  return pending && e && pending.email === e ? pending.password : null;
}

export function forgetPassword(): void {
  pending = null;
}

/**
 * Bezpieczny adres powrotu po logowaniu (`?next=`): tylko ścieżka w tej aplikacji.
 * "//evil.pl" albo "https://…" dałyby przekierowanie na obcą stronę.
 */
export function safeNext(raw: string | null | undefined): string | null {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return null;
  return raw;
}

/** Adres strony z `?next=`, jeśli jest dokąd wrócić. */
export function withNext(path: string, next: string | null, params: Record<string, string> = {}): string {
  const q = new URLSearchParams(params);
  if (next) q.set("next", next);
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}
