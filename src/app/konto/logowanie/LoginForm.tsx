"use client";
// Formularz logowania mieszkańca. Sesja strony to Auth.js (provider "haslo"), tak samo jak personel na stronie startowej.
// Najpierw pytamy API aplikacji (POST /api/auth/login), bo tylko ono mówi, czy konto jest niepotwierdzone (403,
// wtedy serwer wysyła nowy kod i przechodzimy do /konto/kod) albo czy wyczerpano limit prób (429).
// Limit prób jest wspólny dla API i Auth.js i liczy tylko nieudane logowania, więc pomyłka kosztuje jedną próbę:
// przy złym haśle do Auth.js już nie idziemy, a udane logowanie się nie liczy.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { getSession, signIn } from "next-auth/react";
import { useState } from "react";
import { rememberPassword, safeNext, withNext } from "@/lib/konto";
import { ROLE_HOME, isRole } from "@/lib/roles";
import { Komunikat, bladZOdpowiedzi } from "../KontoShell";

export default function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const potwierdzone = params.get("potwierdzone") === "1";
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [haslo, setHaslo] = useState("");
  const [trwa, setTrwa] = useState(false);
  const [blad, setBlad] = useState<string | null>(null);

  async function zaloguj(e: React.FormEvent) {
    e.preventDefault();
    setBlad(null);
    setTrwa(true);
    try {
      const check = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: haslo }),
      });
      if (check.status === 403) {
        rememberPassword(email, haslo);
        router.push(withNext("/konto/kod", next, { email: email.trim(), nowy: "1" }));
        return;
      }
      if (!check.ok) {
        // 401 złe dane, 429 za dużo prób („Spróbuj ponownie za N min.”), 400 puste pola.
        setBlad(await bladZOdpowiedzi(check, "Nieprawidłowy e-mail lub hasło."));
        setTrwa(false);
        return;
      }
      // Hasło dobre. Token aplikacji nie jest stronie potrzebny: zamykamy tę sesję i logujemy przez Auth.js.
      const body = (await check.json().catch(() => null)) as { token?: string } | null;
      if (body?.token) {
        void fetch("/api/auth/logout", { method: "POST", headers: { Authorization: `Bearer ${body.token}` } }).catch(
          () => {},
        );
      }
      const res = await signIn("haslo", { email, password: haslo, redirect: false });
      if (!res?.error) {
        const role = (await getSession())?.user?.role;
        router.replace(next ?? (isRole(role) ? ROLE_HOME[role] : "/obiekty"));
        return;
      }
      setBlad("Nie udało się zalogować. Spróbuj jeszcze raz.");
    } catch {
      setBlad("Brak połączenia z serwerem. Spróbuj jeszcze raz.");
    }
    setTrwa(false);
  }

  return (
    <>
      <form onSubmit={zaloguj} className="flex flex-col gap-4">
        {potwierdzone && <Komunikat tone="ok">Adres potwierdzony. Zaloguj się swoim hasłem.</Komunikat>}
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
            autoComplete="current-password"
            required
            autoFocus={potwierdzone}
            className="field h-11 text-[15px] font-normal"
            value={haslo}
            onChange={(e) => setHaslo(e.target.value)}
          />
        </label>
        {blad && <Komunikat tone="blad">{blad}</Komunikat>}
        <button type="submit" className="btn btn-primary mt-1 h-11" disabled={trwa}>
          {trwa ? "Loguję…" : "Zaloguj się"}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        Nie masz konta?{" "}
        <Link href={withNext("/konto/rejestracja", next)} className="font-semibold text-ink underline underline-offset-2">
          Załóż konto
        </Link>
      </p>
    </>
  );
}
