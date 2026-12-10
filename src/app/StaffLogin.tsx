"use client";
// Logowanie personelu na stronie startowej: e-mail i hasło (Auth.js, provider "haslo")
// oraz, tylko na demo, „Szybkie logowanie” jednym kliknięciem (provider "demo", DEMO_QUICK_LOGIN=1).
// Po zalogowaniu przekierowanie według roli (ROLE_HOME).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSession, signIn } from "next-auth/react";
import { useState } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ROLE_HOME, ROLE_LABEL, isRole, type Role } from "@/lib/roles";
import { logout, useAccount } from "@/lib/use-account";

const SZYBKIE: { role: Role; ikona: IconName; opis: string }[] = [
  { role: "DYREKTOR", ikona: "school", opis: "Blokady i odwołane rezerwacje" },
  { role: "OPERATOR", ikona: "headset", opis: "Mapa zamków i alerty" },
  { role: "TRENER", ikona: "whistle", opis: "Stały kod klubu" },
];

export default function StaffLogin({ quickLogin }: { quickLogin: boolean }) {
  const router = useRouter();
  const { status, user } = useAccount();
  const [email, setEmail] = useState("");
  const [haslo, setHaslo] = useState("");
  const [trwa, setTrwa] = useState<string | null>(null); // "haslo" albo rola szybkiego logowania
  const [blad, setBlad] = useState<string | null>(null);

  async function poZalogowaniu() {
    const s = await getSession();
    const role = s?.user?.role;
    router.push(isRole(role) ? ROLE_HOME[role] : "/");
  }

  async function zaloguj(e: React.FormEvent) {
    e.preventDefault();
    setBlad(null);
    setTrwa("haslo");
    try {
      const res = await signIn("haslo", { email, password: haslo, redirect: false });
      if (res?.error) {
        setBlad("Nieprawidłowy e-mail lub hasło. Konto musi być potwierdzone kodem z maila.");
        setTrwa(null);
        return;
      }
      await poZalogowaniu();
    } catch {
      setBlad("Brak połączenia z serwerem. Spróbuj jeszcze raz.");
      setTrwa(null);
    }
  }

  async function szybko(role: Role) {
    setBlad(null);
    setTrwa(role);
    try {
      const res = await signIn("demo", { role, redirect: false });
      if (res?.error) {
        setBlad("Nie udało się zalogować na konto demo. Sprawdź, czy konta są założone (npm run db:staff).");
        setTrwa(null);
        return;
      }
      await poZalogowaniu();
    } catch {
      setBlad("Brak połączenia z serwerem. Spróbuj jeszcze raz.");
      setTrwa(null);
    }
  }

  // Już zalogowany: zamiast formularza przejście do panelu.
  if (status === "authenticated" && user) {
    return (
      <section id="logowanie" className="panel scroll-mt-6 p-6" aria-labelledby="logowanie-tytul">
        <h2 id="logowanie-tytul" className="text-lg font-semibold">
          {user.name}
        </h2>
        {/* Personel: nazwa to rola, więc pod spodem e-mail. Mieszkaniec: nazwa to e-mail, więc pod spodem rola. */}
        <p className="mt-1 text-sm text-muted">{user.name === user.email ? ROLE_LABEL[user.role] : user.email}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href={ROLE_HOME[user.role]} className="btn btn-primary h-11 px-5">
            Przejdź do panelu
            <Icon name="arrowRight" size={16} />
          </Link>
          <button type="button" className="btn btn-secondary h-11" onClick={() => logout()}>
            Wyloguj
          </button>
        </div>
      </section>
    );
  }

  return (
    <section id="logowanie" className="panel scroll-mt-6 p-6" aria-labelledby="logowanie-tytul">
      <h2 id="logowanie-tytul" className="text-lg font-semibold">
        Logowanie dla szkoły i MOSiR
      </h2>
      <p className="mt-1 text-sm text-muted">Dyrektor, operator albo trener.</p>

      {quickLogin && (
        <div className="mt-5">
          <p className="text-sm font-medium text-ink-soft">Szybkie logowanie na prezentację</p>
          <ul className="mt-2 flex flex-col gap-2">
            {SZYBKIE.map((s) => (
              <li key={s.role}>
                <button
                  type="button"
                  disabled={trwa !== null}
                  onClick={() => szybko(s.role)}
                  className="flex w-full items-center gap-4 rounded-[var(--radius-control)] border border-line px-4 py-3 text-left transition-colors hover:border-line-strong hover:bg-subtle disabled:opacity-60"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink-soft">
                    <Icon name={s.ikona} size={19} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{ROLE_LABEL[s.role]}</span>
                    <span className="block text-sm text-muted">{s.opis}</span>
                  </span>
                  <span className="text-sm text-muted">{trwa === s.role ? "Loguję…" : ""}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex items-center gap-3 text-sm text-muted">
            <span className="h-px flex-1 bg-line" aria-hidden />
            albo e-mailem
            <span className="h-px flex-1 bg-line" aria-hidden />
          </p>
        </div>
      )}

      <form onSubmit={zaloguj} className="mt-4 flex flex-col gap-3">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          E-mail
          <input
            type="email"
            autoComplete="username"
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
            className="field h-11 text-[15px] font-normal"
            value={haslo}
            onChange={(e) => setHaslo(e.target.value)}
          />
        </label>
        {blad && (
          <p role="alert" className="flex items-start gap-2 text-sm text-danger">
            <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
            {blad}
          </p>
        )}
        <button type="submit" className="btn btn-primary mt-1 h-11" disabled={trwa !== null}>
          {trwa === "haslo" ? "Loguję…" : "Zaloguj się"}
        </button>
      </form>

      {quickLogin && (
        <p className="mt-6 border-t border-line pt-4 text-sm text-muted">
          Plan B, gdy telefon albo iPad zawiodą:{" "}
          <button
            type="button"
            className="font-medium text-ink underline underline-offset-2"
            disabled={trwa !== null}
            onClick={() => szybko("MIESZKANIEC")}
          >
            rezerwacja w przeglądarce jako Anna
          </button>{" "}
          i <Link href="/lock/orlik-husarska-brama" className="font-medium text-ink underline underline-offset-2">zamek w przeglądarce</Link>.
        </p>
      )}
    </section>
  );
}
