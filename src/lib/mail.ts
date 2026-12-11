// Wysyłka maili przez Resend (https://resend.com, zwykłe HTTP, bez dodatkowych bibliotek). Tylko serwer.
// Bez RESEND_API_KEY w .env mail nie wychodzi: lokalnie treść ląduje w konsoli `npm run dev`,
// w produkcji tylko temat i zamaskowany adres (mailLogLine).

export type Mail = {
  to: string;
  subject: string;
  /** Wersja tekstowa: obowiązkowa, część skrzynek pokazuje tylko ją. */
  text: string;
  html?: string;
};

export class MailError extends Error {}

/**
 * Czy nowe konto musi potwierdzić adres kodem z maila. EMAIL_VERIFICATION=on|off w .env.
 * Domyślnie (puste): tylko gdy jest RESEND_API_KEY. Bez klucza kod nie dotarłby do nikogo,
 * więc konto jest aktywne od razu po rejestracji (demo, serwer bez skonfigurowanej poczty).
 */
export function emailVerificationRequired(): boolean {
  const flag = process.env.EMAIL_VERIFICATION?.trim().toLowerCase();
  if (flag === "off") return false;
  if (flag === "on") return true;
  return Boolean(process.env.RESEND_API_KEY);
}

const RESEND_URL = "https://api.resend.com/emails";

/** Do wstawiania danych użytkownika (nazwy, e-maile) do HTML maila. */
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Wspólna ramka maili LubSport: nagłówek z marką i stopka. `body` to gotowy HTML. */
export function layout(body: string): string {
  return `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:440px;margin:0 auto;padding:24px;color:#1d2024">
  <p style="font-size:15px;font-weight:700;margin:0 0 20px">LubSport</p>
  ${body}
  <p style="font-size:12px;color:#8a9096;margin:28px 0 0">LubSport · obiekty sportowe szkół w Lublinie</p>
</div>`;
}

/** „anna@lubsport.test” → „a***@lubsport.test”: w logu widać, do kogo poszło, ale nie cały adres. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "***";
  return `${email[0]}***${email.slice(at)}`;
}

/**
 * Wpis w logu zamiast wysłania maila (brak RESEND_API_KEY). W produkcji tylko temat i zamaskowany adres:
 * treść zawiera PIN-y i kody logowania, a logi serwera czyta więcej osób niż skrzynkę mieszkańca.
 * Pełna treść tylko lokalnie, żeby dało się przepisać kod z konsoli `npm run dev`.
 */
export function mailLogLine(mail: Mail, env: NodeJS.ProcessEnv = process.env): string {
  if (env.NODE_ENV === "production") return `[mail] RESEND_API_KEY nieustawiony. Do: ${maskEmail(mail.to)} | ${mail.subject}`;
  return `[mail] RESEND_API_KEY nieustawiony. Do: ${mail.to} | ${mail.subject}\n${mail.text}`;
}

export async function sendMail(mail: Mail): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(mailLogLine(mail));
    return;
  }
  const res = await fetch(RESEND_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.MAIL_FROM ?? "LubSport <onboarding@resend.dev>",
      to: [mail.to],
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error(`[mail] Resend ${res.status}: ${detail}`);
    throw new MailError(`Resend ${res.status}`);
  }
}

export async function sendVerifyCode(email: string, code: string): Promise<void> {
  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;
  await sendMail({
    to: email,
    subject: `Twój kod LubSport: ${spaced}`,
    text: `Cześć!\n\nTwój kod potwierdzający konto w LubSport to: ${spaced}\n\nWpisz go w aplikacji. Kod jest ważny 15 minut.\nJeśli to nie Ty zakładasz konto, zignoruj tę wiadomość.\n\nLubSport · obiekty sportowe szkół w Lublinie`,
    html: layout(`<p style="font-size:15px;margin:0 0 16px">Twój kod potwierdzający konto:</p>
  <p style="font-size:34px;letter-spacing:6px;font-weight:700;margin:0 0 16px;font-family:ui-monospace,Menlo,monospace">${spaced}</p>
  <p style="font-size:14px;color:#5b6168;margin:0 0 8px">Wpisz go w aplikacji. Kod jest ważny 15 minut.</p>
  <p style="font-size:13px;color:#8a9096;margin:16px 0 0">Jeśli to nie Ty zakładasz konto, zignoruj tę wiadomość.</p>`),
  });
}
