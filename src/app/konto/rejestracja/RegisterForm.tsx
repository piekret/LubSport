"use client";
// Formularz rejestracji: POST /api/auth/register {email, password}.
// Serwer z potwierdzaniem maili: kod na maila → /konto/kod?email=… Hasło zostaje w pamięci karty
// (src/lib/konto.ts), żeby po wpisaniu kodu od razu zalogować.
// Serwer bez potwierdzania (needsVerification: false): konto jest aktywne, logujemy od razu.
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { MIN_PASSWORD } from "@/lib/account";
import { rememberPassword, safeNext, withNext } from "@/lib/konto";
import { Komunikat, bladZOdpowiedzi } from "../KontoShell";

export default function RegisterForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const [email, setEmail] = useState("");
  const [haslo, setHaslo] = useState("");
  const [trwa, setTrwa] = useState(false);
  const [blad, setBlad] = useState<{ tekst: string; logowanie?: boolean } | null>(null);
  const brakuje = MIN_PASSWORD - haslo.length;

  async function zaloz(e: React.FormEvent) {
    e.preventDefault();
    setBlad(null);
    setTrwa(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: haslo }),
      });
      if (res.ok) {
        const body = (await res.json()) as { email: string; needsVerification?: boolean; token?: string };
        if (body.needsVerification === false) {
          // Token jest dla aplikacji mobilnej; strona loguje się ciasteczkiem, więc tę sesję od razu kasujemy.
          if (body.token) {
            fetch("/api/auth/logout", { method: "POST", headers: { Authorization: `Bearer ${body.token}` } }).catch(() => {});
          }
          const login = await signIn("haslo", { email: body.email, password: haslo, redirect: false });
          router.replace(login?.error ? withNext("/konto/logowanie", next, { email: body.email }) : (next ?? "/obiekty"));
          return;
        }
        rememberPassword(body.email, haslo);
        router.push(withNext("/konto/kod", next, { email: body.email, nowy: "1" }));
        return;
      }
      if (res.status === 409) setBlad({ tekst: "Konto z tym adresem już istnieje i jest potwierdzone.", logowanie: true });
      else if (res.status === 502) setBlad({ tekst: "Nie udało się wysłać maila, spróbuj za chwilę." });
      else setBlad({ tekst: await bladZOdpowiedzi(res, "Nie udało się założyć konta. Spróbuj jeszcze raz.") });
    } catch {
      setBlad({ tekst: "Brak połączenia z serwerem. Spróbuj jeszcze raz." });
    }
    setTrwa(false);
  }

  return (
    <>
      <form onSubmit={zaloz} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          E-mail
          <input
            type="email"
            autoComplete="email"
            required
            className="field h-11 text-[15px] font-normal"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Hasło
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD}
            aria-describedby="haslo-wskazowka"
            className="field h-11 text-[15px] font-normal"
            value={haslo}
            onChange={(e) => setHaslo(e.target.value)}
          />
          <span id="haslo-wskazowka" className={"text-sm font-normal " + (haslo && brakuje > 0 ? "text-warn" : "text-muted")}>
            {haslo && brakuje > 0 ? `Jeszcze ${brakuje} znaków` : `Co najmniej ${MIN_PASSWORD} znaków`}
          </span>
        </label>
        {blad && (
          <Komunikat tone="blad">
            {blad.tekst}{" "}
            {blad.logowanie && (
              <Link href={withNext("/konto/logowanie", next, { email: email.trim() })} className="font-semibold underline">
                Zaloguj się
              </Link>
            )}
          </Komunikat>
        )}
        <button type="submit" className="btn btn-primary mt-1 h-11" disabled={trwa || !email || brakuje > 0}>
          {trwa ? "Zakładam konto…" : "Załóż konto"}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        Masz już konto?{" "}
        <Link href={withNext("/konto/logowanie", next)} className="font-semibold text-ink underline underline-offset-2">
          Zaloguj się
        </Link>
      </p>
    </>
  );
}
