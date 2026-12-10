"use client";
// Kod z maila: POST /api/auth/verify {email, code}. Po sukcesie logujemy mieszkańca hasłem z rejestracji
// (Auth.js, provider "haslo"). Gdy hasła już nie ma w pamięci (odświeżona strona), odsyłamy na logowanie.
// „Wyślij kod ponownie”: POST /api/auth/resend, przycisk zablokowany 60 s (serwer i tak zwraca 429 przez 30 s).
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { useEffect, useRef, useState } from "react";
import { forgetPassword, pendingPassword, safeNext, withNext } from "@/lib/konto";
import { Komunikat, bladZOdpowiedzi } from "../KontoShell";

const DLUGOSC = 6;
const ODSTEP_S = 60;

export default function CodeForm() {
  const router = useRouter();
  const params = useSearchParams();
  const email = params.get("email") ?? "";
  const next = safeNext(params.get("next"));
  // Kod właśnie wyszedł (rejestracja albo logowanie niepotwierdzonego konta): od razu odliczamy.
  const [czekaj, setCzekaj] = useState(params.get("nowy") === "1" ? ODSTEP_S : 0);
  const [kod, setKod] = useState("");
  const [trwa, setTrwa] = useState(false);
  const [blad, setBlad] = useState<{ tekst: string; logowanie?: boolean } | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const pole = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (czekaj <= 0) return;
    const t = setTimeout(() => setCzekaj((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [czekaj]);

  async function potwierdz(wartosc: string) {
    if (trwa) return;
    setBlad(null);
    setInfo(null);
    setTrwa(true);
    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code: wartosc }),
      });
      if (!res.ok) {
        const tekst = await bladZOdpowiedzi(res, "Nie udało się potwierdzić kodu.");
        setBlad({ tekst, logowanie: res.status === 409 });
        setKod("");
        setTrwa(false);
        pole.current?.focus();
        return;
      }
      // verify zakłada też sesję aplikacji mobilnej (token). Strona jej nie używa, więc ją od razu kasujemy.
      const body = (await res.json().catch(() => null)) as { token?: string } | null;
      if (body?.token) {
        fetch("/api/auth/logout", { method: "POST", headers: { Authorization: `Bearer ${body.token}` } }).catch(() => {});
      }

      const haslo = pendingPassword(email);
      forgetPassword();
      if (haslo) {
        const login = await signIn("haslo", { email, password: haslo, redirect: false });
        if (!login?.error) {
          router.replace(next ?? "/obiekty");
          return;
        }
      }
      router.replace(withNext("/konto/logowanie", next, { email, potwierdzone: "1" }));
    } catch {
      setBlad({ tekst: "Brak połączenia z serwerem. Spróbuj jeszcze raz." });
      setTrwa(false);
    }
  }

  function wpisz(surowe: string) {
    const cyfry = surowe.replace(/\D/g, "").slice(0, DLUGOSC);
    setKod(cyfry);
    if (cyfry.length === DLUGOSC) potwierdz(cyfry);
  }

  async function wyslijPonownie() {
    setBlad(null);
    setInfo(null);
    try {
      const res = await fetch("/api/auth/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (res.ok) {
        setInfo("Wysłaliśmy nowy kod.");
        setCzekaj(ODSTEP_S);
      } else {
        setBlad({ tekst: await bladZOdpowiedzi(res, "Nie udało się wysłać kodu.") });
        if (res.status === 429) setCzekaj(30);
      }
    } catch {
      setBlad({ tekst: "Brak połączenia z serwerem. Spróbuj jeszcze raz." });
    }
  }

  if (!email) {
    return (
      <p className="text-sm text-ink-soft">
        Brakuje adresu e-mail.{" "}
        <Link href="/konto/rejestracja" className="font-semibold text-ink underline">
          Załóż konto
        </Link>{" "}
        albo{" "}
        <Link href="/konto/logowanie" className="font-semibold text-ink underline">
          zaloguj się
        </Link>
        .
      </p>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        potwierdz(kod);
      }}
      className="flex flex-col gap-4"
    >
      <p className="text-sm text-ink-soft">
        Kod wysłaliśmy na <span className="font-semibold text-ink">{email}</span>. Jest ważny 15 minut.
      </p>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Kod z maila
        <input
          ref={pole}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={DLUGOSC}
          autoFocus
          required
          disabled={trwa}
          placeholder="000000"
          className="field h-16 text-center font-mono text-[32px] font-semibold tracking-[0.5em] placeholder:text-line-strong"
          value={kod}
          onChange={(e) => wpisz(e.target.value)}
        />
      </label>
      {blad && (
        <Komunikat tone="blad">
          {blad.tekst}{" "}
          {blad.logowanie && (
            <Link href={withNext("/konto/logowanie", next, { email })} className="font-semibold underline">
              Zaloguj się
            </Link>
          )}
        </Komunikat>
      )}
      {!blad && info && <Komunikat tone="ok">{info}</Komunikat>}
      <button type="submit" className="btn btn-primary h-11" disabled={trwa || kod.length !== DLUGOSC}>
        {trwa ? "Sprawdzam…" : "Potwierdź"}
      </button>
      <button type="button" className="btn btn-quiet h-11" onClick={wyslijPonownie} disabled={czekaj > 0}>
        {czekaj > 0 ? `Wyślij kod ponownie (${czekaj} s)` : "Wyślij kod ponownie"}
      </button>
      <p className="text-center text-sm text-muted">Nie widzisz maila? Zajrzyj do folderu Spam.</p>
    </form>
  );
}
