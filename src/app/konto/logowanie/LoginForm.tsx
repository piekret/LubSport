"use client";
// Formularz logowania mieszkańca. Loguje przez Auth.js (provider "haslo"), tak samo jak personel na stronie startowej.
// Gdy logowanie się nie uda, pytamy API aplikacji (POST /api/auth/login), czy konto jest tylko niepotwierdzone:
// wtedy serwer wysyła nowy kod, a my przechodzimy do /konto/kod (jak w aplikacji mobilnej).
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { getSession, signIn } from "next-auth/react";
import { useState } from "react";
import { rememberPassword, safeNext, withNext } from "@/lib/konto";
import { ROLE_HOME, isRole } from "@/lib/roles";
import { Komunikat } from "../KontoShell";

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
      const res = await signIn("haslo", { email, password: haslo, redirect: false });
      if (!res?.error) {
        const role = (await getSession())?.user?.role;
        router.replace(next ?? (isRole(role) ? ROLE_HOME[role] : "/obiekty"));
        return;
      }
      // Złe hasło czy niepotwierdzone konto? Auth.js tego nie mówi, API aplikacji tak.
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
      if (check.ok) {
        // Nie powinno się zdarzyć (Auth.js odmówił, a API wpuściło). Nie zostawiamy osieroconej sesji aplikacji.
        const body = (await check.json().catch(() => null)) as { token?: string } | null;
        if (body?.token) {
          await fetch("/api/auth/logout", { method: "POST", headers: { Authorization: `Bearer ${body.token}` } });
        }
      }
      setBlad("Nieprawidłowy e-mail lub hasło.");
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
